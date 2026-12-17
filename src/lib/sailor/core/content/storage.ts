// Where an entity's values live in the database.
//
// Shared by the schema generator (cli/, loaded as plain .ts) and the runtime,
// so it must only import relative files that themselves import nothing:
// no `$sailor`, `$app` or generated modules.

import { toSnakeCase } from '../utils/string';

export type EntityKind = 'collection' | 'global' | 'block';

/**
 * Where a field's value is stored:
 * - `column`: a column on the entity's row (the `_locales` row when localized)
 * - `array`: rows in a child table, one per array element
 * - `file`: rows in a child table, one per picked file
 * - `junction`: many-to-many edges in a junction table
 * - `tags`: the shared taggables table
 * - `reverse`: the other side's junction; nothing of its own
 */
export type StorageKind = 'column' | 'array' | 'file' | 'junction' | 'tags' | 'reverse';

/**
 * A field as a template declares it and `generated/fields.ts` holds it. Loose
 * on purpose: field types carry their own keys (options, items, relation, …).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type FieldConfig = Record<string, any>;

/** The parts of a field definition storage cares about. */
export interface StoredField {
  type?: string;
  relation?: { type?: string; through?: string };
  items?: { type?: string; multiple?: boolean; properties?: Record<string, StoredField> };
  file?: { multiple?: boolean };
  nestable?: boolean;
}

export function storageKind(field: StoredField | undefined): StorageKind {
  switch (field?.type) {
    case 'array':
      return 'array';
    case 'file':
      return 'file';
    case 'tags':
      return 'tags';
    case 'reverse':
      return 'reverse';
    case 'relation':
      return field.relation?.type === 'many-to-many' ? 'junction' : 'column';
    default:
      return 'column';
  }
}

/** The main table of a collection, global or block type. `slug` is the definition key. */
export function mainTable(kind: EntityKind, slug: string): string {
  return `${kind}_${slug}`;
}

/** The per-locale sibling of a localized entity's main table. */
export function localesTable(kind: EntityKind, slug: string): string {
  return `${mainTable(kind, slug)}_locales`;
}

/** The column on a `_locales` row that points back at its main row. */
export function localesForeignKey(slug: string): string {
  return `${slug}_id`;
}

/**
 * Columns that stay on the main row of a localized entity; every other column
 * moves to `_locales`. Collections keep `author` on main, globals translate it.
 */
export function mainOnlyColumns(kind: EntityKind): ReadonlySet<string> {
  return kind === 'collection'
    ? new Set(['id', 'created_at', 'deleted_at', 'deleted_by', 'author'])
    : new Set(['id', 'created_at', 'deleted_at', 'deleted_by']);
}

/**
 * The child table for an array or file field. `parent` is the table the field
 * sits on: the main table for top-level fields, the array table for fields
 * inside array rows.
 */
export function childTable(parent: string, fieldName: string): string {
  return `${parent}_${toSnakeCase(fieldName)}`;
}

/**
 * Every array and file-field table, mapped to the table it hangs off, from the
 * generated definitions (`generated/fields.ts`'s `fieldConfigurations`). Table
 * names can't tell: `block_shot_image_dark` could hang off `block_shot` or off
 * `block_shot_image`.
 */
export function childTableParents(
  definitions: Partial<Record<'collections' | 'globals' | 'blocks', Record<string, FieldConfig>>>
): Map<string, string> {
  const parents = new Map<string, string>();
  const walk = (table: string, fields: Record<string, StoredField> | undefined) => {
    for (const [name, field] of Object.entries(fields ?? {})) {
      const kind = storageKind(field);
      if (kind !== 'array' && kind !== 'file') continue;
      const child = childTable(table, name);
      parents.set(child, table);
      if (kind === 'array') walk(child, field.items?.properties);
    }
  };
  const groups = [
    ['collections', 'collection'],
    ['globals', 'global'],
    ['blocks', 'block']
  ] as const;
  for (const [group, kind] of groups) {
    for (const [slug, definition] of Object.entries(definitions[group] ?? {})) {
      walk(mainTable(kind, slug), definition.fields);
    }
  }
  return parents;
}

/**
 * The column on an array table that points at its owner: `<kind>_id` for a
 * top-level array, `parent_id` (the enclosing array row) when nested.
 */
export function arrayOwnerColumn(kind: EntityKind, nested: boolean): string {
  return nested ? 'parent_id' : ownerColumn(kind);
}

/** The column on array and junction tables that holds the owning entity's id. */
export function ownerColumn(kind: EntityKind): `${EntityKind}_id` {
  return `${kind}_id`;
}

/** The junction table the generator creates for a many-to-many field. */
export function defaultJunctionTable(slug: string, fieldName: string): string {
  return `junction_${slug}_${toSnakeCase(fieldName)}`;
}

/** The junction table a many-to-many field reads and writes, honouring `relation.through`. */
export function junctionTable(slug: string, fieldName: string, field?: StoredField): string {
  return field?.relation?.through || defaultJunctionTable(slug, fieldName);
}

/** A table holding rows that hang off an entity's Owner, keyed by `column`. */
export interface OwnedTable {
  table: string;
  column: string;
  storage: 'array' | 'file' | 'junction';
}

/**
 * The tables keyed directly on an entity's Owner: its top-level arrays, file
 * fields and many-to-many junctions. Rows below those (nested arrays, files on
 * array rows) key on the row above and don't move with the Owner.
 */
export function ownedTables(
  kind: EntityKind,
  slug: string,
  fields: Record<string, StoredField>
): OwnedTable[] {
  const main = mainTable(kind, slug);
  const out: OwnedTable[] = [];
  for (const [name, field] of Object.entries(fields)) {
    const storage = storageKind(field);
    if (storage === 'array') {
      out.push({ table: childTable(main, name), column: ownerColumn(kind), storage });
    } else if (storage === 'file') {
      out.push({ table: childTable(main, name), column: 'parent_id', storage });
    } else if (storage === 'junction') {
      out.push({ table: junctionTable(slug, name, field), column: ownerColumn(kind), storage });
    }
  }
  return out;
}

/** The `taggable_type` an entity's tags are stored under. */
export function taggableType(kind: EntityKind, slug: string): string {
  return mainTable(kind, slug);
}

/**
 * The id an item's child values belong to: its translation when localized,
 * otherwise the item itself.
 */
export function ownerId(itemId: string, translationId?: string | null): string {
  return translationId ?? itemId;
}

/**
 * Bring a submitted value into the shape its storage expects. Forms send
 * strings, pickers send objects, and JSON may arrive serialized; each kind
 * gets one canonical shape:
 * - `column`: a scalar (booleans coerced, relation picks unwrapped to an id)
 * - `array`: an array of row objects
 * - `file`, `junction`, `reverse`: an array of ids
 * - `tags`: an array (names or tag objects, as `TagService.toTagNames` takes)
 */
export function normalizeInput(field: StoredField | undefined, raw: unknown): unknown {
  const kind = storageKind(field);
  if (kind === 'array') return toList(raw).filter(isRecord);
  if (kind === 'tags') return toList(raw);
  if (kind === 'file' || kind === 'junction' || kind === 'reverse') {
    return toList(raw)
      .map(toId)
      .filter((id): id is string => id !== null);
  }
  if (field?.type === 'boolean') return raw === true || raw === 'true' || raw === '1' || raw === 1;
  if (field?.type === 'number') {
    if (raw === '' || raw === null || raw === undefined) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }
  if (field?.type === 'relation') return unwrapId(raw);
  return raw;
}

/**
 * Unwrap a single-relation value (`'id'`, `{ id }`, `['id']`, `[{ id }]`, or a
 * JSON string of those) to its id, or null.
 */
export function unwrapId(raw: unknown): string | null {
  return toId(firstOf(parseJson(raw)));
}

function parseJson(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('[') && !trimmed.startsWith('{')) return raw;
  try {
    return JSON.parse(trimmed);
  } catch {
    return raw;
  }
}

function toList(raw: unknown): unknown[] {
  const value = parseJson(raw);
  if (Array.isArray(value)) return value;
  if (value === null || value === undefined || value === '') return [];
  return [value];
}

function firstOf(value: unknown): unknown {
  return Array.isArray(value) ? value[0] : value;
}

function toId(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  if (isRecord(value) && value.id !== undefined && value.id !== null && value.id !== '') {
    return String(value.id);
  }
  return null;
}

function isRecord(value: unknown): value is FieldConfig {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
