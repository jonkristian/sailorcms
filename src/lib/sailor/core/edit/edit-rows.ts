// On-page editing of one row of an array: the save goes through `saveEntity`
// like any other, with the array's rows as they stand, by id, and only the
// edited row carrying the change. Rows keep the values they don't list, so the
// other rows and their nested arrays stay as they are.

import { and, asc, eq } from 'drizzle-orm';
import {
  childTable,
  localesForeignKey,
  localesTable,
  mainTable,
  ownerColumn,
  type FieldConfig
} from '../content/storage';
import type { EditKind, EditTarget, RowStep } from './edit-ref';

// Drizzle tables are looked up by name at runtime.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;

export interface RowEditDeps {
  db: Loose;
  schema: Record<string, Loose>;
  /** `generated/fields.ts`'s `fieldConfigurations`. */
  definitions: Partial<Record<'collections' | 'globals' | 'blocks', Record<string, FieldConfig>>>;
}

const GROUP = { collection: 'collections', global: 'globals', block: 'blocks' } as const;

export function createRowEdit(deps: RowEditDeps) {
  const { db } = deps;

  const tables = new Map<string, Loose>();
  for (const value of Object.values(deps.schema)) {
    const name = value?.[Symbol.for('drizzle:Name')];
    if (typeof name === 'string') tables.set(name, value);
  }

  const definitionOf = (kind: EditKind, slug: string): FieldConfig | undefined =>
    deps.definitions[GROUP[kind]]?.[slug];
  const fieldsOf = (kind: EditKind, slug: string): Record<string, FieldConfig> =>
    definitionOf(kind, slug)?.fields ?? {};

  /** The fields of the row at the end of `path`, or null when the path leaves the arrays. */
  function rowFields(target: EditTarget, path: RowStep[]): Record<string, FieldConfig> | null {
    let fields = fieldsOf(target.kind, target.slug);
    for (const step of path) {
      const field = fields[step.field];
      if (field?.type !== 'array') return null;
      fields = field.items?.properties ?? {};
    }
    return fields;
  }

  /**
   * The locale whose rows `owner` holds, when it is `target`'s: `null` for an
   * entity that isn't localized, the translation's locale when it is.
   * Undefined when `owner` belongs to something else.
   */
  async function ownersLocale(
    target: EditTarget,
    owner: string
  ): Promise<string | null | undefined> {
    if (definitionOf(target.kind, target.slug)?.localized !== true) {
      return owner === target.id ? null : undefined;
    }
    const t = tables.get(localesTable(target.kind, target.slug));
    if (!t) return undefined;
    const [row] = await db
      .select({ locale: t.locale })
      .from(t)
      .where(and(eq(t.id, owner), eq(t[localesForeignKey(target.slug)], target.id)))
      .limit(1);
    return row ? row.locale : undefined;
  }

  async function rowsOf(
    tableName: string,
    ownerCol: string,
    owner: string,
    array: FieldConfig | undefined,
    path: RowStep[],
    depth: number,
    field: string,
    value: unknown
  ): Promise<Loose[] | null> {
    const t = tables.get(tableName);
    if (!t || array?.type !== 'array') return null;
    const rows: Loose[] = await db
      .select()
      .from(t)
      .where(eq(t[ownerCol], owner))
      .orderBy(asc(t.sort));
    const step = path[depth];
    // A nestable array keeps its tree in parent_id, which a row without it loses
    const tree = depth === 0 && !!array.nestable;
    const out: Loose[] = [];
    let found = false;
    for (const row of rows) {
      const kept = { id: row.id, ...(tree && { parent_id: row.parent_id ?? null }) };
      if (row.id !== step.id) {
        out.push(kept);
        continue;
      }
      found = true;
      const next = path[depth + 1];
      if (!next) {
        out.push({ ...kept, [field]: value });
        continue;
      }
      const nested = await rowsOf(
        childTable(tableName, next.field),
        'parent_id',
        row.id,
        array.items?.properties?.[next.field],
        path,
        depth + 1,
        field,
        value
      );
      if (!nested) return null;
      out.push({ ...kept, [next.field]: nested });
    }
    return found ? out : null;
  }

  /**
   * What `saveEntity` takes to set `field` of the row at the end of `path` to
   * `value`, and the locale to save it in. Null when the row isn't `target`'s.
   */
  async function rowEdit(
    target: EditTarget,
    path: RowStep[],
    field: string,
    value: unknown
  ): Promise<{ data: Record<string, unknown>; locale: string | null } | null> {
    const [first] = path;
    if (!first) return null;
    const array = fieldsOf(target.kind, target.slug)[first.field];
    const tableName = childTable(mainTable(target.kind, target.slug), first.field);
    const t = tables.get(tableName);
    if (!t || array?.type !== 'array') return null;
    const ownerCol = ownerColumn(target.kind);
    const [row] = await db
      .select({ owner: t[ownerCol] })
      .from(t)
      .where(eq(t.id, first.id))
      .limit(1);
    if (!row?.owner) return null;
    const locale = await ownersLocale(target, row.owner);
    if (locale === undefined) return null;
    const rows = await rowsOf(tableName, ownerCol, row.owner, array, path, 0, field, value);
    return rows ? { data: { [first.field]: rows }, locale } : null;
  }

  return { rowFields, rowEdit };
}
