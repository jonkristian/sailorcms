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
  user: SaveUser;
  /** What the user may do. Both default to true (CLI and imports). */
  allow?: { create: boolean; update: boolean };
}

export type SaveResult =
  | { success: true; itemId: string; entityId: string }
  | { success: false; error: string; field?: string };

export type SaveManyResult =
  | { success: true; items: { itemId: string; entityId: string }[] }
  | { success: false; error: string; field?: string };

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
  user: SaveUser;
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

export function createSaveModule(deps: SaveDeps) {
  const { db, schema } = deps;

  const table = (name: string): Loose => schema[name];
  const hasColumn = (t: Loose, column: string): boolean =>
    !!t && typeof t === 'object' && column in t && !!t[column]?.name;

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
    if (!user?.id) throw new SaveError('Unauthorized');
    if (kind !== 'global') throw new SaveError(`Saving ${kind}s is not supported yet`);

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

    // Split the submission into row columns and everything stored elsewhere
    const columns: Record<string, unknown> = {};
    const children: [string, FieldConfig, unknown][] = [];
    for (const [name, raw] of Object.entries(data)) {
      const field = fields[name];
      if (!field || SYSTEM_COLUMNS.has(name)) continue;
      const value = normalizeInput(field, raw);
      if (storageKind(field) === 'column') columns[name] = value;
      else children.push([name, field, value]);
    }
    if (typeof columns.slug === 'string') columns.slug = slugify(columns.slug);
    if (columns.sort === null) delete columns.sort;
    if (columns.author === null || columns.author === '') delete columns.author;
    if (columns.parent_id === itemId) columns.parent_id = null;

    const now = new Date();
    const [existingMain] = await tx
      .select({ id: main.id })
      .from(main)
      .where(eq(main.id, itemId))
      .limit(1);

    let entityId = itemId;
    let created = !existingMain;

    if (!locales) {
      const values = only(columns, main);
      if (values.slug) {
        values.slug = await findUniqueSlug(tx, {
          table: main,
          slug: values.slug,
          excludeId: itemId
        });
      }
      if (existingMain) {
        if (!allow.update) throw new SaveError('You do not have permission to update content');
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
          ...(hasColumn(main, 'created_at') ? { created_at: now } : {}),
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
          ...(hasColumn(main, 'created_at') ? { created_at: now } : {})
        });
      }

      const fk = localesForeignKey(slug);
      const [existingLocale] = await tx
        .select({ id: locales.id })
        .from(locales)
        .where(and(eq(locales[fk], itemId), eq(locales.locale, locale)))
        .limit(1);

      if (!existingLocale && !localeValues.slug && hasColumn(locales, 'slug')) {
        const title = localeValues.title ?? columns.title;
        if (typeof title === 'string' && title) localeValues.slug = slugify(title);
      }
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
          await writeFiles(tx, childTable(mainName, name), owner, kind, value as string[], now);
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
          await writeReverse(tx, field, itemId, value as string[], now);
          break;
      }
    }

    return { kind, slug, itemId, entityId, locale, created, data, user };
  }

  /** `values` limited to columns `t` has. */
  function only(values: Record<string, unknown>, t: Loose): Record<string, Loose> {
    return Object.fromEntries(Object.entries(values).filter(([key]) => hasColumn(t, key)));
  }

  function stamp(t: Loose, now: Date, user: SaveUser): Record<string, unknown> {
    return {
      ...(hasColumn(t, 'updated_at') ? { updated_at: now } : {}),
      ...(hasColumn(t, 'last_modified_by') ? { last_modified_by: user.id } : {})
    };
  }

  /** Field defaults for a new row, plus the author. */
  function defaults(
    fields: Record<string, FieldConfig>,
    t: Loose,
    user: SaveUser,
    given: Record<string, unknown>
  ): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const [name, field] of Object.entries(fields)) {
      if (name in given || field?.default === undefined || SYSTEM_COLUMNS.has(name)) continue;
      if (storageKind(field) === 'column' && hasColumn(t, name)) {
        out[name] = normalizeInput(field, field.default);
      }
    }
    if (hasColumn(t, 'author') && !given.author) out.author = user.id;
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

    // An id held by another owner's row (a copied item, say) gets a fresh one
    const submitted = rows.map((row) => (typeof row.id === 'string' && row.id ? row.id : null));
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
            normalizeInput(propField, row[prop]) as string[],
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
   * Bring a file field's links in line with `fileIds`. Links to files still
   * picked are kept (with their alt text) and reordered.
   */
  async function writeFiles(
    tx: Loose,
    tableName: string,
    parentId: string,
    parentType: EntityKind,
    fileIds: string[],
    now: Date
  ): Promise<void> {
    const t = table(tableName);
    if (!t) return;
    const wanted = [...new Set(fileIds)];
    const existing: Loose[] = await tx
      .select({ id: t.id, file_id: t.file_id })
      .from(t)
      .where(eq(t.parent_id, parentId));

    const linkByFile = new Map<string, string>();
    const stale: string[] = [];
    for (const link of existing) {
      if (wanted.includes(link.file_id) && !linkByFile.has(link.file_id)) {
        linkByFile.set(link.file_id, link.id);
      } else {
        stale.push(link.id);
      }
    }
    if (stale.length) await tx.delete(t).where(inArray(t.id, stale));

    for (const [sort, fileId] of wanted.entries()) {
      const linkId = linkByFile.get(fileId);
      if (linkId) {
        await tx.update(t).set({ sort }).where(eq(t.id, linkId));
      } else {
        await tx.insert(t).values({
          id: generateUUID(),
          parent_id: parentId,
          parent_type: parentType,
          file_id: fileId,
          sort,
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
    now: Date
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
    const visible: Loose[] = await tx
      .select({ owner: ownerCol })
      .from(j)
      .innerJoin(ownerTable, eq(ownerTable.id, ownerCol))
      .where(
        hasColumn(ownerTable, 'deleted_at')
          ? and(eq(j.target_id, targetId), isNull(ownerTable.deleted_at))
          : eq(j.target_id, targetId)
      );
    const before = visible.map((row) => row.owner as string);
    const wanted = [...new Set(ownerIds)];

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
    return {
      success: true,
      items: saved.map(({ itemId, entityId }) => ({ itemId, entityId }))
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
export function describeFailure(error: unknown): { error: string; field?: string } {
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
