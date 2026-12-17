// An item's child data: the values stored outside its row (files, arrays,
// relations, tags, reverse fields), loaded onto the row. Shared by the admin
// editors and the public getters, which differ only in `mode`.

import { and, asc, eq, inArray } from 'drizzle-orm';
import { db } from '../db/index.server';
import * as schema from '$sailor/generated/schema';
import { liveOnly } from '../db/soft-delete';
import { TagService } from '../services/tag.server';
import { loadJunctionValues } from '../data/loaders/junction-values.server';
import {
  loadManyToManyRelations,
  loadOneToXRelations,
  type RelationStatus
} from '../data/loaders/relation-loader';
import { loadReverseRelations } from '../data/loaders/reverse-loader';
import { fieldsOf } from './definitions';
import { cropFits, cropOption, parseUsageCrop } from '../files/file-use';
import { labelsOf } from './rows.server';
import {
  childTable,
  mainTable,
  ownerColumn,
  storageKind,
  taggableType,
  type EntityKind,
  type FieldConfig
} from './storage';

// Drizzle tables are looked up by name at runtime.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;

const tables = new Map<string, Loose>();
for (const value of Object.values(schema)) {
  const name = (value as Loose)?.[Symbol.for('drizzle:Name')];
  if (typeof name === 'string') tables.set(name, value);
}

export interface ChildOptions {
  /** The id child data hangs off: the translation when localized, else the item. */
  ownerId: string | null | undefined;
  /**
   * - `editor`: what the admin forms edit: file ids (`''` for an empty single
   *   file), relations as `{ id, title }`
   * - `site`: relations resolved to their items, recursively
   */
  mode: 'editor' | 'site';
  /** Relation targets in this status. Defaults to `all` for the editor, `published` for the site. */
  status?: RelationStatus;
  /** Site mode: full file objects instead of ids. */
  fullFiles?: boolean;
  /** Load tags. Defaults to true. */
  tags?: boolean;
  /** Load reverse fields. Defaults to true. */
  reverse?: boolean;
  /**
   * Editor mode: relation columns as `{ id, title }` for the form to label.
   * Defaults to true; lists turn it off, since they read the ids (a tree's
   * `parent_id` among them) and save them back.
   */
  labels?: boolean;
  /** The fields to load; defaults to the definition's. */
  fields?: Record<string, FieldConfig>;
  /** Relation nesting depth, for the relation loader's cap. */
  depth?: number;
}

/** Load an item's child data onto it. */
export async function loadChildren(
  kind: EntityKind,
  slug: string,
  item: Record<string, Loose>,
  opts: ChildOptions
): Promise<void> {
  const fields = opts.fields ?? fieldsOf(kind, slug);
  const status = opts.status ?? (opts.mode === 'editor' ? 'all' : 'published');
  const owner = opts.ownerId ?? null;
  const main = mainTable(kind, slug);

  for (const [name, field] of Object.entries(fields)) {
    switch (storageKind(field)) {
      case 'file':
        item[name] = await fileValue(childTable(main, name), owner, field, opts);
        break;
      case 'array':
        item[name] = owner
          ? await arrayRows(childTable(main, name), ownerColumn(kind), owner, field, opts, status)
          : [];
        break;
      case 'junction':
        if (opts.mode === 'editor') {
          item[name] = owner
            ? await loadJunctionValues(slug, ownerColumn(kind), owner, name, field)
            : [];
        }
        break;
      case 'tags':
        if (opts.tags !== false) {
          item[name] = owner
            ? await TagService.getTagsForEntity(taggableType(kind, slug), owner)
            : [];
        }
        break;
      case 'column':
        if (opts.mode === 'editor' && opts.labels !== false && field.type === 'relation') {
          item[name] = await relationLabel(field, item[name]);
        }
        break;
    }
  }

  if (opts.mode === 'site') {
    await loadOneToXRelations(item, fields, opts.fullFiles ?? false, status, opts.depth ?? 0);
    await loadManyToManyRelations(
      item,
      fields,
      slug,
      ownerColumn(kind),
      opts.fullFiles ?? false,
      status,
      opts.depth ?? 0,
      owner
    );
  }
  if (opts.reverse !== false && kind !== 'block') {
    await loadReverseRelations(item, fields, status);
  }
}

/** A single relation's value for the editor: `{ id, title }`, or the id when its target is gone. */
async function relationLabel(field: FieldConfig, value: unknown): Promise<unknown> {
  if (typeof value !== 'string' || !value) return value;
  const target = field.relation?.targetGlobal
    ? (['global', field.relation.targetGlobal] as const)
    : field.relation?.targetCollection
      ? (['collection', field.relation.targetCollection] as const)
      : null;
  if (!target) return value;
  const label = (await labelsOf(target[0], target[1], [value])).get(value);
  return label ? { id: value, title: label.title } : value;
}

/**
 * A file field's value in picker order. Editor: ids, or `{ id, crop,
 * alt_override }` for a use with settings of its own. Site with `fullFiles`:
 * file objects, a use's alt text as `alt` and its crop as `crop` (dropped
 * when the field's crop option no longer fits it).
 */
async function fileValue(
  tableName: string,
  parentId: string | null,
  field: FieldConfig,
  opts: ChildOptions
): Promise<unknown> {
  const multiple = !!(field.items || field.file || {}).multiple;
  const t = tables.get(tableName);
  const links: { file_id: string; alt_override: string | null; crop: string | null }[] =
    t && parentId
      ? (
          await db
            .select({
              file_id: t.file_id,
              alt_override: t.alt_override,
              ...(t.crop ? { crop: t.crop } : {})
            })
            .from(t)
            .where(eq(t.parent_id, parentId))
            .orderBy(asc(t.sort))
        ).filter((row: Loose) => row.file_id)
      : [];

  if (opts.mode === 'site' && opts.fullFiles && links.length) {
    const found: Loose[] = await db
      .select()
      .from(schema.files)
      .where(
        and(
          inArray(
            schema.files.id,
            links.map((link) => link.file_id)
          ),
          liveOnly(schema.files)
        )
      );
    const byId = new Map(found.map((file) => [file.id, file]));
    const option = cropOption(field);
    const objects = links
      .map((link) => {
        const file = byId.get(link.file_id);
        if (!file) return null;
        const crop = parseUsageCrop(link.crop);
        return {
          ...file,
          alt: link.alt_override ?? file.alt,
          alt_override: link.alt_override ?? null,
          crop: cropFits(crop, option) ? crop : null
        };
      })
      .filter(Boolean);
    return multiple ? objects : (objects[0] ?? null);
  }

  const items = links.map((link) => {
    const crop = parseUsageCrop(link.crop);
    if (opts.mode !== 'editor' || (!crop && !link.alt_override)) return link.file_id;
    return { id: link.file_id, crop, alt_override: link.alt_override ?? null };
  });
  if (multiple) return items;
  return items[0] ?? (opts.mode === 'editor' ? '' : null);
}

/**
 * An array field's rows in order, each with its nested arrays and files, and
 * on the site its single relations resolved.
 */
async function arrayRows(
  tableName: string,
  ownerCol: string,
  owner: string,
  field: FieldConfig,
  opts: ChildOptions,
  status: RelationStatus
): Promise<Loose[]> {
  const t = tables.get(tableName);
  if (!t) return [];
  const props: Record<string, FieldConfig> = field.items?.properties ?? {};
  const rows: Loose[] = await db
    .select()
    .from(t)
    .where(eq(t[ownerCol], owner))
    .orderBy(asc(t.sort));

  for (const row of rows) {
    for (const [prop, propField] of Object.entries(props)) {
      const storage = storageKind(propField);
      if (storage === 'file') {
        row[prop] = await fileValue(childTable(tableName, prop), row.id, propField, opts);
      } else if (storage === 'array') {
        row[prop] = await arrayRows(
          childTable(tableName, prop),
          'parent_id',
          row.id,
          propField,
          opts,
          status
        );
      }
    }
    if (opts.mode === 'site') {
      await loadOneToXRelations(row, props, opts.fullFiles ?? false, status, opts.depth ?? 0);
    }
  }
  return rows;
}
