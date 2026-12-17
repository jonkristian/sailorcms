// The save module: writes an entity's submitted values to every table they
// live in, inside one transaction, then runs the after-save steps.
//
// Built by `createSaveModule({ db, schema, definitions, … })` so tests can hand
// it an in-memory database and the fixture schema; `save.server.ts` holds the
// app's instance. It imports nothing generated and nothing from SvelteKit.

import { and, eq, inArray, isNull, max } from 'drizzle-orm';
import { generateUUID, slugify } from '../utils/common';
import { findUniqueSlug } from '../utils/unique-slug';
import { replaceTags, toTagNames } from './tag-writes';
import { audiencesValue } from './audiences';
import { cropOption, fileUsesInput, type FileUseInput } from '../files/file-use';
import {
  childTable,
  junctionTable,
  localesForeignKey,
  localesTable,
  mainOnlyColumns,
  mainTable,
  normalizeInput,
  ownerColumn,
  ownerId,
  storageKind,
  taggableType,
  unwrapId,
  type EntityKind,
  type FieldConfig
} from './storage';

// Drizzle tables and executors are looked up by name at runtime.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;

export interface SaveUser {
  id: string;
  email?: string | null;
  name?: string | null;
  role?: string | null;
  /** The access token the save came through, for the revision it records. */
  tokenId?: string | null;
}

export interface SaveInput {
  kind: EntityKind;
  /** The definition key. */
  slug: string;
  /** The item id. Flat globals ignore it; a new item without one gets a fresh id. */
  id?: string;
  /** Submitted values by field name. Fields left out are not touched. */
  data: Record<string, unknown>;
  /** The translation to write, for localized entities. Defaults to the default locale. */
  locale?: string | null;
  /** Who is saving; null for anonymous writes such as a public form. Checking access is the caller's job. */
  user: SaveUser | null;
  /** What the user may do. Both default to true (CLI and imports). */
  allow?: { create: boolean; update: boolean };
  /** Dates to record instead of now, for imports that carry their own. */
  dates?: { created?: Date; updated?: Date };
  /** Run the template's lifecycle hooks and add redirects for URLs the save moves. Defaults to true; imports turn them off and add their own redirects. */
  hooks?: boolean;
  /**
   * The `updated_at` the caller's copy was loaded at. If the stored row is
   * newer, someone else saved in between and the save fails with `conflict`
   * instead of overwriting their changes. Left out, the save always writes.
   */
  expected?: Date | string | number | null;
}

/** Who saved over the copy a conflicting save started from, and when. */
export interface SaveConflict {
  at: Date;
  by: string | null;
  byName: string | null;
}

export type SaveFailure = {
  success: false;
  error: string;
  field?: string;
  conflict?: SaveConflict;
};

export type SaveResult =
  { success: true; itemId: string; entityId: string; updatedAt: Date } | SaveFailure;

export type SaveManyResult =
  { success: true; items: { itemId: string; entityId: string; updatedAt: Date }[] } | SaveFailure;

/** What a save wrote, handed to the after-save steps. */
export interface SavedEntity {
  kind: EntityKind;
  slug: string;
  itemId: string;
  /** The Owner: the translation row when localized, otherwise the item. */
  entityId: string;
  locale: string | null;
  created: boolean;
  data: Record<string, unknown>;
  user: SaveUser | null;
  hooks: boolean;
  /** The `updated_at` the save stamped. */
  updatedAt: Date;
}

/** A many-to-many as `generated/relations.ts` lists it. */
export interface ForwardRelationLike {
  ownerType: EntityKind;
  ownerSlug: string;
  junction: string;
  ownerKey: string;
}

export interface SaveDeps {
  db: Loose;
  schema: Record<string, Loose>;
  /** `generated/fields.ts`'s `fieldConfigurations`. */
  definitions: Partial<Record<'collections' | 'globals' | 'blocks', Record<string, FieldConfig>>>;
  /** `generated/relations.ts`'s `forwardRelations`, for reverse fields. */
  relations?: Record<string, ForwardRelationLike>;
  defaultLocale?: () => string | null | undefined;
  /**
   * Runs once per saved entity after the transaction commits: search,
   * revisions, hooks. Must not throw; a failure here never undoes a save.
   */
  afterSave?: (saved: SavedEntity) => Promise<void>;
  /**
   * Runs before the transaction with what is about to be saved, for steps
   * that compare before and after (such as redirects for moved URLs). It may
   * return a step to run with the saved entities once the save commits. Must
   * not throw.
   */
  beforeSave?: (inputs: SaveInput[]) => Promise<((saved: SavedEntity[]) => Promise<void>) | void>;
}

const GROUP = { collection: 'collections', global: 'globals', block: 'blocks' } as const;

/** Columns the save sets itself; submitted values for them are ignored. */
const SYSTEM_COLUMNS = new Set([
  'id',
  'created_at',
  'updated_at',
  'last_modified_by',
  'deleted_at',
  'deleted_by'
]);

class SaveError extends Error {
  constructor(
    message: string,
    readonly field?: string
  ) {
    super(message);
  }
}

class ConflictError extends SaveError {
  constructor(readonly conflict: SaveConflict) {
    super('Someone else saved this after you opened it');
  }
}

function toDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value as string | number);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Timestamps are stored in seconds, so compare at that precision. */
const seconds = (date: Date) => Math.floor(date.getTime() / 1000);

export function createSaveModule(deps: SaveDeps) {
  const { db, schema } = deps;

  // Tables by their database name; a few export under another key (`blockGroups`)
  const byName = new Map<string, Loose>();
  for (const value of Object.values(schema)) {
    const name = value?.[Symbol.for('drizzle:Name')];
    if (typeof name === 'string') byName.set(name, value);
  }
  const table = (name: string): Loose => byName.get(name);
  const hasColumn = (t: Loose, column: string): boolean =>
    !!t && typeof t === 'object' && column in t && !!t[column]?.name;

  /** Fail with a conflict if row `id` in `t` was saved after `expected`. */
  async function checkExpected(tx: Loose, t: Loose, id: string, expected: unknown): Promise<void> {
    const since = toDate(expected);
    if (!since || !hasColumn(t, 'updated_at')) return;
    const by = hasColumn(t, 'last_modified_by');
    const [row] = await tx
      .select({ at: t.updated_at, ...(by ? { by: t.last_modified_by } : {}) })
      .from(t)
      .where(eq(t.id, id))
      .limit(1);
    const at = toDate(row?.at);
    if (!at || seconds(at) <= seconds(since)) return;
    const users = table('users');
    let byName: string | null = null;
    if (row.by && users) {
      const [user] = await tx
        .select({ name: users.name, email: users.email })
        .from(users)
        .where(eq(users.id, row.by))
        .limit(1);
      byName = user?.name || user?.email || null;
    }
    throw new ConflictError({ at, by: row.by ?? null, byName });
  }

  function definitionOf(kind: EntityKind, slug: string): FieldConfig {
    const definition = deps.definitions[GROUP[kind]]?.[slug];
    if (!definition) throw new SaveError(`Unknown ${kind} '${slug}'`);
    return definition;
  }

  /** Write one entity inside `tx`. */
  async function write(tx: Loose, input: SaveInput): Promise<SavedEntity> {
    const { kind, slug, user } = input;
    const data = input.data ?? {};
    const allow = input.allow ?? { create: true, update: true };
    if (kind === 'block') return writeStandaloneBlock(tx, input);

    const definition = definitionOf(kind, slug);
    const fields: Record<string, FieldConfig> = definition.fields ?? {};
    const isFlat = kind === 'global' && definition.dataType === 'flat';
    const itemId = isFlat
      ? slug
      : input.id || (typeof data.id === 'string' && data.id) || generateUUID();

    const mainName = mainTable(kind, slug);
    const main = table(mainName);
    if (!main) throw new SaveError(`Table '${mainName}' not found; run db:update`);
    const locales = definition.localized ? table(localesTable(kind, slug)) : null;
    if (definition.localized && !locales) {
      throw new SaveError(`Table '${localesTable(kind, slug)}' not found; run db:update`);
    }
    const locale = locales ? input.locale || deps.defaultLocale?.() || null : null;
    if (locales && !locale) throw new SaveError(`No locale given for '${slug}' and no default set`);

    const { columns, children } = split(fields, data);
    if (typeof columns.slug === 'string') columns.slug = slugify(columns.slug);
    if (columns.sort === null) delete columns.sort;
    if ('author' in columns) columns.author = unwrapId(columns.author);
    if (columns.author === null) delete columns.author;
    if ('parent_id' in columns) columns.parent_id = unwrapId(columns.parent_id);
    if (columns.parent_id === itemId) columns.parent_id = null;

    const now = input.dates?.updated ?? new Date();
    const createdAt = input.dates?.created ?? now;
    const [existingMain] = await tx
      .select({ id: main.id })
      .from(main)
      .where(eq(main.id, itemId))
      .limit(1);

    let entityId = itemId;
    let created = !existingMain;

    if (!locales) {
      const values = only(columns, main);
      fillSlug(values, main, !existingMain);
      if (values.slug) {
        values.slug = await findUniqueSlug(tx, {
          table: main,
          slug: values.slug,
          excludeId: itemId
        });
      }
      if (existingMain) {
        if (!allow.update) throw new SaveError('You do not have permission to update content');
        await checkExpected(tx, main, itemId, input.expected);
        await tx
          .update(main)
          .set({ ...values, ...stamp(main, now, user) })
          .where(eq(main.id, itemId));
      } else {
        if (!allow.create) throw new SaveError('You do not have permission to create content');
        await tx.insert(main).values({
          ...defaults(fields, main, user, values),
          ...values,
          id: itemId,
          ...(hasColumn(main, 'created_at') ? { created_at: createdAt } : {}),
          ...stamp(main, now, user)
        });
      }
    } else {
      // The main row keeps identity (and, for collections, author); the
      // submitted content goes on the translation row
      const keepOnMain = mainOnlyColumns(kind);
      const mainValues = only(
        Object.fromEntries(Object.entries(columns).filter(([key]) => keepOnMain.has(key))),
        main
      );
      const localeValues = only(
        Object.fromEntries(Object.entries(columns).filter(([key]) => !keepOnMain.has(key))),
        locales
      );

      if (existingMain) {
        if (!allow.update) throw new SaveError('You do not have permission to update content');
        if (Object.keys(mainValues).length > 0) {
          await tx.update(main).set(mainValues).where(eq(main.id, itemId));
        }
      } else {
        if (!allow.create) throw new SaveError('You do not have permission to create content');
        await tx.insert(main).values({
          ...defaults(fields, main, user, mainValues),
          ...mainValues,
          id: itemId,
          ...(hasColumn(main, 'created_at') ? { created_at: createdAt } : {})
        });
      }

      const fk = localesForeignKey(slug);
      const [existingLocale] = await tx
        .select({ id: locales.id })
        .from(locales)
        .where(and(eq(locales[fk], itemId), eq(locales.locale, locale)))
        .limit(1);

      fillSlug(localeValues, locales, !existingLocale, columns.title);
      if (localeValues.slug) {
        localeValues.slug = await findUniqueSlug(tx, {
          table: locales,
          slug: localeValues.slug,
          excludeId: existingLocale?.id ?? null,
          locale,
          localeColumn: 'locale'
        });
      }

      if (existingLocale) {
        entityId = existingLocale.id;
        created = false;
        await checkExpected(tx, locales, entityId, input.expected);
        await tx
          .update(locales)
          .set({ ...localeValues, ...stamp(locales, now, user) })
          .where(eq(locales.id, entityId));
      } else {
        entityId = generateUUID();
        created = true;
        await tx.insert(locales).values({
          ...defaults(fields, locales, user, localeValues),
          ...localeValues,
          id: entityId,
          [fk]: itemId,
          locale,
          ...stamp(locales, now, user)
        });
      }
    }

    // Child values hang off the Owner: the translation when localized
    const owner = ownerId(itemId, locales ? entityId : null);
    await writeChildren(tx, kind, slug, owner, itemId, children, now, locale);

    if (kind === 'collection') {
      // Groups first, so blocks can follow a group that got a fresh id
      const groupIds = Array.isArray(data.blockGroups)
        ? await writeGroups(tx, owner, data.blockGroups as Loose[], now)
        : new Map<string, string>();
      if (Array.isArray(data.blocks)) {
        await writeBlocks(tx, owner, data.blocks as Loose[], groupIds, now, user);
      }
    }

    return {
      kind,
      slug,
      itemId,
      entityId,
      locale,
      created,
      data,
      user,
      hooks: input.hooks !== false,
      updatedAt: now
    };
  }

  /**
   * Write the values stored outside the entity's row: arrays, files,
   * junctions and tags keyed on `owner`, reverse fields on `targetId`.
   */
  async function writeChildren(
    tx: Loose,
    kind: EntityKind,
    slug: string,
    owner: string,
    targetId: string,
    children: [string, FieldConfig, unknown][],
    now: Date,
    locale: string | null = null
  ): Promise<void> {
    const mainName = mainTable(kind, slug);
    for (const [name, field, value] of children) {
      switch (storageKind(field)) {
        case 'array':
          await writeRows(
            tx,
            kind,
            childTable(mainName, name),
            ownerColumn(kind),
            owner,
            field,
            value as Loose[],
            false,
            now
          );
          break;
        case 'file':
          await writeFiles(
            tx,
            childTable(mainName, name),
            owner,
            kind,
            value as FileUseInput[],
            now
          );
          break;
        case 'junction':
          await writeEdges(
            tx,
            junctionTable(slug, name, field),
            ownerColumn(kind),
            owner,
            value as string[],
            now
          );
          break;
        case 'tags':
          await replaceTags(
            tx,
            { tags: table('tags'), taggables: table('taggables') },
            taggableType(kind, slug),
            owner,
            toTagNames(value)
          );
          break;
        case 'reverse':
          // This item is the junction's target, which is always a main row id
          await writeReverse(tx, field, targetId, value as string[], now, locale);
          break;
      }
    }
  }

  /** Split submitted values into row columns and values stored elsewhere. */
  function split(fields: Record<string, FieldConfig>, data: Record<string, unknown>) {
    const columns: Record<string, unknown> = {};
    const children: [string, FieldConfig, unknown][] = [];
    for (const [name, raw] of Object.entries(data)) {
      const field = fields[name];
      if (!field || SYSTEM_COLUMNS.has(name)) continue;
      const kind = storageKind(field);
      if (kind === 'column') columns[name] = normalizeInput(field, raw);
      else
        children.push([
          name,
          field,
          kind === 'file' ? fileUsesInput(raw, cropOption(field)) : normalizeInput(field, raw)
        ]);
    }
    return { columns, children };
  }

  /**
   * Ids for submitted rows: a missing id, or one another owner's row already
   * holds (a copied item, say), gets a fresh one. Returns the ids in order and
   * the old-to-new mapping.
   */
  async function claimIds(
    tx: Loose,
    t: Loose,
    owned: Set<string>,
    submitted: (string | null)[]
  ): Promise<{ ids: string[]; renamed: Map<string, string> }> {
    const foreign = submitted.filter((id): id is string => !!id && !owned.has(id));
    const taken = new Set<string>(
      foreign.length
        ? (await tx.select({ id: t.id }).from(t).where(inArray(t.id, foreign))).map(
            (r: Loose) => r.id
          )
        : []
    );
    const renamed = new Map<string, string>();
    const ids = submitted.map((id) => {
      const next = !id || taken.has(id) ? generateUUID() : id;
      if (id) renamed.set(id, next);
      return next;
    });
    return { ids, renamed };
  }

  const idOf = (row: Loose): string | null =>
    row && typeof row.id === 'string' && row.id ? row.id : null;

  /** Bring a collection item's block groups in line with `groups`. Returns old-to-new ids. */
  async function writeGroups(
    tx: Loose,
    owner: string,
    groups: Loose[],
    now: Date
  ): Promise<Map<string, string>> {
    const t = table('block_groups');
    if (!t) return new Map();
    const rows = groups.filter((group) => group && typeof group === 'object');
    const existing: Loose[] = await tx
      .select({ id: t.id })
      .from(t)
      .where(eq(t.collection_id, owner));
    const owned = new Set<string>(existing.map((row) => row.id));
    const { ids, renamed } = await claimIds(tx, t, owned, rows.map(idOf));
    const kept = new Set(ids);
    const gone = [...owned].filter((id) => !kept.has(id));
    if (gone.length) await tx.delete(t).where(inArray(t.id, gone));

    for (const [i, group] of rows.entries()) {
      const values: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(group)) {
        if (SYSTEM_COLUMNS.has(key) || key === 'collection_id' || value === undefined) continue;
        if (hasColumn(t, key)) values[key] = key === 'audiences' ? audiencesValue(value) : value;
      }
      values.sort = Number.isFinite(Number(group.sort)) ? Number(group.sort) : i;
      values.updated_at = now;
      if (owned.has(ids[i])) {
        await tx.update(t).set(values).where(eq(t.id, ids[i]));
      } else {
        await tx.insert(t).values({ ...values, id: ids[i], collection_id: owner, created_at: now });
      }
    }
    return renamed;
  }

  /**
   * Bring a collection item's blocks in line with `blocks`, matched by id
   * across every block type: blocks that are gone are deleted with their
   * arrays, files, relations and tags.
   */
  async function writeBlocks(
    tx: Loose,
    owner: string,
    blocks: Loose[],
    groupIds: Map<string, string>,
    now: Date,
    user: SaveUser | null
  ): Promise<void> {
    const types = deps.definitions.blocks ?? {};
    const submitted = blocks.filter(
      (block) =>
        block &&
        typeof block.blockType === 'string' &&
        types[block.blockType] &&
        table(mainTable('block', block.blockType))
    );

    for (const type of Object.keys(types)) {
      const t = table(mainTable('block', type));
      if (!t || !hasColumn(t, 'collection_id')) continue;
      const existing: Loose[] = await tx
        .select({ id: t.id })
        .from(t)
        .where(eq(t.collection_id, owner));
      const owned = new Set<string>(existing.map((row) => row.id));
      const mine = submitted.filter((block) => block.blockType === type);
      const { ids } = await claimIds(tx, t, owned, mine.map(idOf));
      const kept = new Set(ids);
      await deleteBlocks(
        tx,
        type,
        [...owned].filter((id) => !kept.has(id))
      );

      for (const [i, block] of mine.entries()) {
        const group = typeof block.group_id === 'string' ? block.group_id : null;
        await writeBlock(
          tx,
          type,
          ids[i],
          isRecord(block.content) ? block.content : {},
          {
            collection_id: owner,
            group_id: group ? (groupIds.get(group) ?? group) : null,
            sort: Number.isFinite(Number(block.sort))
              ? Number(block.sort)
              : submitted.indexOf(block)
          },
          owned.has(ids[i]),
          now,
          user
        );
      }
    }
  }

  /** Write one block row and its child values. */
  async function writeBlock(
    tx: Loose,
    type: string,
    id: string,
    content: Record<string, unknown>,
    place: Record<string, unknown> | null,
    exists: boolean,
    now: Date,
    user: SaveUser | null
  ): Promise<void> {
    const fields: Record<string, FieldConfig> = definitionOf('block', type).fields ?? {};
    const t = table(mainTable('block', type));
    const { columns, children } = split(fields, content);
    delete columns.sort;
    if ('audiences' in columns) columns.audiences = audiencesValue(columns.audiences);
    const values = { ...only(columns, t), ...(place ?? {}) };
    if (hasColumn(t, 'updated_at')) values.updated_at = now;

    if (exists) {
      await tx.update(t).set(values).where(eq(t.id, id));
    } else {
      await tx.insert(t).values({
        ...requiredBlanks(fields, t, values),
        ...defaults(fields, t, user, values),
        ...values,
        id,
        ...(hasColumn(t, 'created_at') ? { created_at: now } : {})
      });
    }
    await writeChildren(tx, 'block', type, id, id, children, now);
  }

  /**
   * An item needs a slug for its URL: an empty one, or none on a new row, is
   * made from the title, as the editor's "Generate slug from title" would.
   */
  function fillSlug(
    values: Record<string, unknown>,
    t: Loose,
    creating: boolean,
    title: unknown = values.title
  ): void {
    if (!hasColumn(t, 'slug') || values.slug) return;
    if (!creating && !('slug' in values)) return;
    if (typeof title === 'string' && title.trim()) values.slug = slugify(title);
  }

  /** Empty values for required block columns the submission left out. */
  function requiredBlanks(
    fields: Record<string, FieldConfig>,
    t: Loose,
    given: Record<string, unknown>
  ): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [name, field] of Object.entries(fields)) {
      if (!field?.required || name in given || SYSTEM_COLUMNS.has(name)) continue;
      if (storageKind(field) !== 'column' || !hasColumn(t, name)) continue;
      out[name] = field.type === 'boolean' ? false : field.type === 'number' ? 0 : '';
    }
    return out;
  }

  /** Delete blocks of one type with their arrays, files, relations and tags. */
  async function deleteBlocks(tx: Loose, type: string, ids: string[]): Promise<void> {
    const t = table(mainTable('block', type));
    if (!t || ids.length === 0) return;
    const blockMain = mainTable('block', type);
    for (const [name, field] of Object.entries(definitionOf('block', type).fields ?? {})) {
      const storage = storageKind(field as FieldConfig);
      if (storage === 'array') {
        const rowsTable = childTable(blockMain, name);
        const rows = table(rowsTable);
        if (!rows) continue;
        const below: Loose[] = await tx
          .select({ id: rows.id })
          .from(rows)
          .where(inArray(rows[ownerColumn('block')], ids));
        await deleteRows(
          tx,
          rowsTable,
          (field as FieldConfig).items?.properties ?? {},
          below.map((row) => row.id)
        );
      } else if (storage === 'file') {
        const files = table(childTable(blockMain, name));
        if (files) await tx.delete(files).where(inArray(files.parent_id, ids));
      } else if (storage === 'junction') {
        const j = table(junctionTable(type, name, field as FieldConfig));
        if (j) await tx.delete(j).where(inArray(j[ownerColumn('block')], ids));
      } else if (storage === 'tags') {
        const taggables = table('taggables');
        await tx
          .delete(taggables)
          .where(
            and(
              eq(taggables.taggable_type, taggableType('block', type)),
              inArray(taggables.taggable_id, ids)
            )
          );
      }
    }
    await tx.delete(t).where(inArray(t.id, ids));
  }

  /** A block saved on its own: it must exist, and keeps its place. */
  async function writeStandaloneBlock(tx: Loose, input: SaveInput): Promise<SavedEntity> {
    const { slug, user } = input;
    definitionOf('block', slug);
    const t = table(mainTable('block', slug));
    const id = input.id;
    const [existing] = id ? await tx.select({ id: t.id }).from(t).where(eq(t.id, id)).limit(1) : [];
    if (!existing) throw new SaveError('Blocks are created with their collection item');
    if (input.allow && !input.allow.update) {
      throw new SaveError('You do not have permission to update content');
    }
    await checkExpected(tx, t, existing.id, input.expected);
    const now = new Date();
    await writeBlock(tx, slug, existing.id, input.data ?? {}, null, true, now, user);
    return {
      kind: 'block',
      slug,
      itemId: existing.id,
      entityId: existing.id,
      locale: null,
      created: false,
      data: input.data ?? {},
      user,
      hooks: input.hooks !== false,
      updatedAt: now
    };
  }

  /** `values` limited to columns `t` has. */
  function only(values: Record<string, unknown>, t: Loose): Record<string, Loose> {
    return Object.fromEntries(Object.entries(values).filter(([key]) => hasColumn(t, key)));
  }

  function stamp(t: Loose, now: Date, user: SaveUser | null): Record<string, unknown> {
    return {
      ...(hasColumn(t, 'updated_at') ? { updated_at: now } : {}),
      ...(hasColumn(t, 'last_modified_by') ? { last_modified_by: user?.id ?? null } : {})
    };
  }

  /** Field defaults for a new row, plus the author. */
  function defaults(
    fields: Record<string, FieldConfig>,
    t: Loose,
    user: SaveUser | null,
    given: Record<string, unknown>
  ): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [name, field] of Object.entries(fields)) {
      if (name in given || field?.default === undefined || SYSTEM_COLUMNS.has(name)) continue;
      if (storageKind(field) === 'column' && hasColumn(t, name)) {
        out[name] = normalizeInput(field, field.default);
      }
    }
    if (hasColumn(t, 'author') && !given.author) out.author = user?.id ?? null;
    return out;
  }

  /**
   * Bring an array table in line with `rows`, matched by id: rows that are gone
   * are deleted with everything below them, the rest are updated or inserted in
   * order. Nested arrays recurse with the row as their owner.
   */
  async function writeRows(
    tx: Loose,
    kind: EntityKind,
    tableName: string,
    ownerCol: string,
    owner: string,
    field: FieldConfig,
    rows: Loose[],
    nested: boolean,
    now: Date
  ): Promise<void> {
    const t = table(tableName);
    if (!t) return;
    const props: Record<string, FieldConfig> = field.items?.properties ?? {};

    const existing: Loose[] = await tx.select({ id: t.id }).from(t).where(eq(t[ownerCol], owner));
    const owned = new Set<string>(existing.map((row) => row.id));

    const { ids, renamed } = await claimIds(tx, t, owned, rows.map(idOf));
    const kept = new Set(ids);

    await deleteRows(
      tx,
      tableName,
      props,
      [...owned].filter((id) => !kept.has(id))
    );

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const id = ids[i];
      const values: Record<string, unknown> = { sort: i };
      if (hasColumn(t, 'updated_at')) values.updated_at = now;
      for (const [prop, propField] of Object.entries(props)) {
        if (prop === 'parent_id' || !(prop in row)) continue;
        if (storageKind(propField) === 'column' && hasColumn(t, prop)) {
          values[prop] = normalizeInput(propField, row[prop]);
        }
      }
      // A nestable array keeps its tree in parent_id; a nested array's parent_id is its owner
      if (!nested && field.nestable && hasColumn(t, 'parent_id')) {
        const parent =
          typeof row.parent_id === 'string' ? (renamed.get(row.parent_id) ?? null) : null;
        values.parent_id = parent && parent !== id && kept.has(parent) ? parent : null;
      }

      if (owned.has(id)) {
        await tx.update(t).set(values).where(eq(t.id, id));
      } else {
        await tx.insert(t).values({
          ...values,
          id,
          [ownerCol]: owner,
          ...(hasColumn(t, 'created_at') ? { created_at: now } : {})
        });
      }

      for (const [prop, propField] of Object.entries(props)) {
        if (!(prop in row)) continue;
        const storage = storageKind(propField);
        if (storage === 'file') {
          await writeFiles(
            tx,
            childTable(tableName, prop),
            id,
            kind,
            fileUsesInput(row[prop], cropOption(propField)),
            now
          );
        } else if (storage === 'array') {
          await writeRows(
            tx,
            kind,
            childTable(tableName, prop),
            'parent_id',
            id,
            propField,
            normalizeInput(propField, row[prop]) as Loose[],
            true,
            now
          );
        }
      }
    }
  }

  /** Delete array rows with their files and nested rows, deepest first. */
  async function deleteRows(
    tx: Loose,
    tableName: string,
    props: Record<string, FieldConfig>,
    ids: string[]
  ): Promise<void> {
    const t = table(tableName);
    if (!t || ids.length === 0) return;
    for (const [prop, propField] of Object.entries(props)) {
      const childName = childTable(tableName, prop);
      const child = table(childName);
      if (!child) continue;
      const storage = storageKind(propField);
      if (storage === 'file') {
        await tx.delete(child).where(inArray(child.parent_id, ids));
      } else if (storage === 'array') {
        const below: Loose[] = await tx
          .select({ id: child.id })
          .from(child)
          .where(inArray(child.parent_id, ids));
        await deleteRows(
          tx,
          childName,
          propField.items?.properties ?? {},
          below.map((row) => row.id)
        );
      }
    }
    await tx.delete(t).where(inArray(t.id, ids));
  }

  /**
   * Bring a file field's links in line with `uses`. Links to files still
   * picked are kept with their own settings (crop, alt text) and reordered;
   * a setting a use sends replaces the stored one.
   */
  async function writeFiles(
    tx: Loose,
    tableName: string,
    parentId: string,
    parentType: EntityKind,
    uses: FileUseInput[],
    now: Date
  ): Promise<void> {
    const t = table(tableName);
    if (!t) return;
    const wanted = new Set(uses.map((use) => use.id));
    const existing: Loose[] = await tx
      .select({ id: t.id, file_id: t.file_id })
      .from(t)
      .where(eq(t.parent_id, parentId));

    const linkByFile = new Map<string, string>();
    const stale: string[] = [];
    for (const link of existing) {
      if (wanted.has(link.file_id) && !linkByFile.has(link.file_id)) {
        linkByFile.set(link.file_id, link.id);
      } else {
        stale.push(link.id);
      }
    }
    if (stale.length) await tx.delete(t).where(inArray(t.id, stale));

    for (const [sort, use] of uses.entries()) {
      const settings: Record<string, string | null> = {};
      if (use.crop !== undefined && hasColumn(t, 'crop')) settings.crop = use.crop;
      if (use.alt_override !== undefined) settings.alt_override = use.alt_override;
      const linkId = linkByFile.get(use.id);
      if (linkId) {
        await tx
          .update(t)
          .set({ sort, ...settings })
          .where(eq(t.id, linkId));
      } else {
        await tx.insert(t).values({
          id: generateUUID(),
          parent_id: parentId,
          parent_type: parentType,
          file_id: use.id,
          sort,
          ...settings,
          created_at: now
        });
      }
    }
  }

  /**
   * Replace an owner's many-to-many edges. The picker's order becomes `sort`;
   * `inverse_sort` is the target's order of its owners, so it's carried over,
   * and a target new to this owner goes after the target's ordered owners.
   */
  async function writeEdges(
    tx: Loose,
    tableName: string,
    ownerCol: string,
    owner: string,
    targetIds: string[],
    now: Date
  ): Promise<void> {
    const j = table(tableName);
    if (!j) return;
    const existing: Loose[] = await tx
      .select({ target_id: j.target_id, inverse_sort: j.inverse_sort })
      .from(j)
      .where(eq(j[ownerCol], owner));
    const inverseSortOf = new Map<string, number>(
      existing.map((edge) => [edge.target_id, Number(edge.inverse_sort ?? 0)])
    );

    await tx.delete(j).where(eq(j[ownerCol], owner));

    for (const [sort, targetId] of [...new Set(targetIds)].entries()) {
      let inverseSort = inverseSortOf.get(targetId);
      if (inverseSort === undefined) {
        const [tail] = await tx
          .select({ top: max(j.inverse_sort) })
          .from(j)
          .where(eq(j.target_id, targetId));
        const top = Number(tail?.top ?? 0);
        inverseSort = top > 0 ? top + 1 : 0;
      }
      await tx.insert(j).values({
        id: generateUUID(),
        [ownerCol]: owner,
        target_id: targetId,
        sort,
        inverse_sort: inverseSort,
        created_at: now,
        updated_at: now
      });
    }
  }

  /**
   * Write a reverse field to the forward side's junction. Reconciled by target,
   * so an owner's edges to other targets stay; only owners the editor could see
   * (live ones) count as removed. Order goes to `inverse_sort`.
   */
  async function writeReverse(
    tx: Loose,
    field: FieldConfig,
    targetId: string,
    ownerIds: string[],
    now: Date,
    locale: string | null
  ): Promise<void> {
    const spec = field.reverse ?? {};
    if (spec.editable === false) return;
    const fromType: EntityKind | null = spec.fromCollection
      ? 'collection'
      : spec.fromGlobal
        ? 'global'
        : spec.fromBlock
          ? 'block'
          : null;
    const fromSlug = spec.fromCollection || spec.fromGlobal || spec.fromBlock;
    const relation =
      fromType && fromSlug && spec.field
        ? deps.relations?.[`${fromType}:${fromSlug}:${spec.field}`]
        : undefined;
    const j = relation ? table(relation.junction) : null;
    const ownerTable = relation ? table(mainTable(relation.ownerType, relation.ownerSlug)) : null;
    if (!relation || !j || !ownerTable) return;

    const ownerCol = j[relation.ownerKey];

    // A localized owner's edges hang off its translation: the one in the
    // saving locale (the default locale for a plain target). The editor works
    // in main ids, so map them over; owners without that translation are left out.
    const ownerDefinition =
      relation.ownerType === 'block'
        ? null
        : deps.definitions[GROUP[relation.ownerType]]?.[relation.ownerSlug];
    const ownerLocales =
      ownerDefinition?.localized === true
        ? table(localesTable(relation.ownerType, relation.ownerSlug))
        : null;
    const fk = localesForeignKey(relation.ownerSlug);
    const scope = locale || deps.defaultLocale?.() || '';

    const visible: Loose[] = ownerLocales
      ? await tx
          .select({ owner: ownerCol })
          .from(j)
          .innerJoin(ownerLocales, eq(ownerLocales.id, ownerCol))
          .innerJoin(ownerTable, eq(ownerTable.id, ownerLocales[fk]))
          .where(
            and(
              ...[
                eq(j.target_id, targetId),
                eq(ownerLocales.locale, scope),
                hasColumn(ownerTable, 'deleted_at') ? isNull(ownerTable.deleted_at) : undefined
              ].filter(Boolean)
            )
          )
      : await tx
          .select({ owner: ownerCol })
          .from(j)
          .innerJoin(ownerTable, eq(ownerTable.id, ownerCol))
          .where(
            hasColumn(ownerTable, 'deleted_at')
              ? and(eq(j.target_id, targetId), isNull(ownerTable.deleted_at))
              : eq(j.target_id, targetId)
          );
    const before = visible.map((row) => row.owner as string);

    let wanted = [...new Set(ownerIds)];
    if (ownerLocales && wanted.length) {
      const translations: Loose[] = await tx
        .select({ id: ownerLocales.id, main: ownerLocales[fk] })
        .from(ownerLocales)
        .where(and(inArray(ownerLocales[fk], wanted), eq(ownerLocales.locale, scope)));
      const byMain = new Map(translations.map((row) => [row.main, row.id]));
      wanted = wanted.map((id) => byMain.get(id)).filter((id): id is string => !!id);
    }

    const removed = before.filter((id) => !wanted.includes(id));
    if (removed.length) {
      await tx.delete(j).where(and(eq(j.target_id, targetId), inArray(ownerCol, removed)));
    }

    for (const [position, owner] of wanted.entries()) {
      if (before.includes(owner)) {
        await tx
          .update(j)
          .set({ inverse_sort: position, updated_at: now })
          .where(and(eq(j.target_id, targetId), eq(ownerCol, owner)));
        continue;
      }
      // New edge: it also joins the owner's own list, after what's there
      const [tail] = await tx
        .select({ top: max(j.sort) })
        .from(j)
        .where(eq(ownerCol, owner));
      const sort = tail?.top === null || tail?.top === undefined ? 0 : Number(tail.top) + 1;
      await tx.insert(j).values({
        id: generateUUID(),
        [relation.ownerKey]: owner,
        target_id: targetId,
        sort,
        inverse_sort: position,
        created_at: now,
        updated_at: now
      });
    }
  }

  async function runAfterSave(saved: SavedEntity[]): Promise<void> {
    if (!deps.afterSave) return;
    for (const entity of saved) {
      try {
        await deps.afterSave(entity);
      } catch {
        // afterSave reports its own failures; the save has committed
      }
    }
  }

  /** Save several entities in one transaction: all of them, or none. */
  async function saveMany(inputs: SaveInput[]): Promise<SaveManyResult> {
    const afterCommit = await deps.beforeSave?.(inputs);
    let saved: SavedEntity[];
    try {
      saved = await db.transaction(async (tx: Loose) => {
        const out: SavedEntity[] = [];
        for (const input of inputs) out.push(await write(tx, input));
        return out;
      });
    } catch (error) {
      return { success: false, ...describeFailure(error) };
    }
    await runAfterSave(saved);
    await afterCommit?.(saved);
    return {
      success: true,
      items: saved.map(({ itemId, entityId, updatedAt }) => ({ itemId, entityId, updatedAt }))
    };
  }

  /** Save one entity: create it or update it, with all its child values. */
  async function saveEntity(input: SaveInput): Promise<SaveResult> {
    const result = await saveMany([input]);
    return result.success ? { success: true, ...result.items[0] } : result;
  }

  return { saveEntity, saveMany };
}

export type SaveModule = ReturnType<typeof createSaveModule>;

/** A failed save as a message an editor can act on, naming the field when known. */
export function describeFailure(error: unknown): Omit<SaveFailure, 'success'> {
  if (error instanceof ConflictError) return { error: error.message, conflict: error.conflict };
  if (error instanceof SaveError) return { error: error.message, field: error.field };

  // libsql and drizzle put the database's reason on `cause`
  const parts: string[] = [];
  const seen = new Set<unknown>();
  let current: Loose = error;
  while (current && !seen.has(current)) {
    seen.add(current);
    if (current.message) parts.push(String(current.message));
    if (current.code) parts.push(String(current.code));
    current = current.cause;
  }
  const blob = parts.join(' ');

  const columnOf = (match: RegExpMatchArray) => match[1].split('.').pop() ?? match[1];
  const unique = blob.match(/UNIQUE constraint failed:\s*([^\s,]+)/i);
  if (unique) return { error: `Duplicate value for ${columnOf(unique)}.`, field: columnOf(unique) };
  const notNull = blob.match(/NOT NULL constraint failed:\s*([^\s,]+)/i);
  if (notNull) {
    return { error: `Required field missing: ${columnOf(notNull)}.`, field: columnOf(notNull) };
  }
  if (/FOREIGN KEY constraint failed/i.test(blob)) {
    return { error: 'Referenced item no longer exists.' };
  }
  return { error: error instanceof Error ? error.message : 'Failed to save' };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
