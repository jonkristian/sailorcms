// Where files are used. Nothing records it as files are picked, so this reads the
// content tables (collections, globals, blocks and their child tables) for file ids:
// file fields hold them in a column or a child table's `file_id`, rich text in
// `data-file-id`. Any text column counts, so new field types are covered too.

import { eq, getTableColumns, getTableName, is, isNull, Table } from 'drizzle-orm';
import { db } from '../db/index.server';
import * as schema from '$sailor/generated/schema';
import { labelsOf } from '../content/rows.server';
import { fieldConfigurations } from '$sailor/generated/fields';

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** A place a file is used: the item or global it belongs to, linked. */
export type FileUse = { title: string; href: string };

type Row = Record<string, any>;

const tables = new Map<string, any>();
for (const value of Object.values(schema)) {
  if (!is(value, Table)) continue;
  tables.set(getTableName(value), value);
}

function contentTables() {
  return [...tables.entries()].filter(
    ([name]) => /^(collection|global|block)_/.test(name) && !name.endsWith('_types')
  );
}

/** Each content row holding any of `fileIds`, by file id. */
async function scan(fileIds: Set<string>, onlyFirst = false) {
  const found = new Map<string, Array<{ table: string; row: Row }>>();
  if (!fileIds.size) return found;

  for (const [name, table] of contentTables()) {
    const columns = getTableColumns(table);
    const text = Object.entries(columns).filter(
      ([key, column]: [string, any]) => column.dataType === 'string' && key !== 'id'
    );
    if (!text.length) continue;

    const rows: Row[] = await db
      .select(columns)
      .from(table)
      .where(columns.deleted_at ? isNull(columns.deleted_at) : undefined);
    for (const row of rows) {
      for (const [key] of text) {
        const value = row[key];
        if (typeof value !== 'string' || value.length < 36) continue;
        for (const id of value.match(UUID) ?? []) {
          const fileId = id.toLowerCase();
          if (!fileIds.has(fileId)) continue;
          const uses = found.get(fileId) ?? [];
          if (onlyFirst && uses.length) continue;
          uses.push({ table: name, row });
          found.set(fileId, uses);
        }
      }
    }
  }
  return found;
}

/** The ids, among `fileIds`, used somewhere in the content. */
export async function usedFileIds(fileIds: string[]): Promise<Set<string>> {
  const found = await scan(new Set(fileIds.map((id) => id.toLowerCase())), true);
  return new Set(fileIds.filter((id) => found.has(id.toLowerCase())));
}

/** The live files no content uses. */
export async function unusedFileIds(): Promise<string[]> {
  const files = schema.files;
  const live = await db.select({ id: files.id }).from(files).where(isNull(files.deleted_at));
  const used = await usedFileIds(live.map((row: { id: string }) => row.id));
  return live.map((row: { id: string }) => row.id).filter((id: string) => !used.has(id));
}

/** The items and globals a file is used in. */
export async function fileUses(fileId: string): Promise<FileUse[]> {
  const found = (await scan(new Set([fileId.toLowerCase()]))).get(fileId.toLowerCase()) ?? [];
  const uses = new Map<string, FileUse>();
  for (const { table, row } of found) {
    const use = await ownerOf(table, row, 0);
    if (use) uses.set(use.href, use);
  }
  return [...uses.values()];
}

async function rowById(table: string, id: unknown): Promise<Row | null> {
  const t = tables.get(table);
  if (!t || typeof id !== 'string') return null;
  const [row] = await db.select().from(t).where(eq(t.id, id)).limit(1);
  return row ?? null;
}

/** The table a child table hangs off: the longest other table name it starts with. */
function parentTable(name: string) {
  const parts = name.split('_');
  for (let i = parts.length - 1; i > 1; i--) {
    const candidate = parts.slice(0, i).join('_');
    if (tables.has(candidate)) return candidate;
  }
  return null;
}

async function ownerOf(table: string, row: Row, depth: number): Promise<FileUse | null> {
  if (depth > 8) return null;

  // A translation row stands for its item
  const localized = table.match(/^(collection|global)_(.+)_locales$/);
  if (localized) {
    const [, kind, slug] = localized;
    return itemUse(kind as 'collection' | 'global', slug, row[`${slug}_id`]);
  }

  const main = table.match(/^(collection|global)_(.+)$/);
  if (main && (fieldConfigurations as any)[`${main[1]}s`]?.[main[2]]) {
    return itemUse(main[1] as 'collection' | 'global', main[2], row.id);
  }

  // A block belongs to an item, or to the translation of one
  if (/^block_/.test(table) && !parentTable(table) && row.collection_id) {
    return collectionItemById(row.collection_id);
  }

  const parent = parentTable(table);
  if (!parent) return null;
  const parentId = row.block_id ?? row.global_id ?? row.collection_id ?? row.parent_id;
  const parentRow = await rowById(parent, parentId);
  if (parentRow) return ownerOf(parent, parentRow, depth + 1);
  // A translated item's fields point at its translation row instead
  const entity = parent.match(/^(collection|global)_(.+)$/);
  const locales = tables.get(`${parent}_locales`);
  if (!entity || !locales || typeof parentId !== 'string') return null;
  const [translation] = await db
    .select({ item: locales[`${entity[2]}_id`] })
    .from(locales)
    .where(eq(locales.id, parentId))
    .limit(1);
  return translation
    ? itemUse(entity[1] as 'collection' | 'global', entity[2], translation.item)
    : null;
}

/** The collection item with this id, matched on its main row or a translation row. */
async function collectionItemById(id: string): Promise<FileUse | null> {
  for (const slug of Object.keys((fieldConfigurations as any).collections ?? {})) {
    if (await rowById(`collection_${slug}`, id)) return itemUse('collection', slug, id);
    const locales = tables.get(`collection_${slug}_locales`);
    if (!locales) continue;
    const [row] = await db
      .select({ item: locales[`${slug}_id`] })
      .from(locales)
      .where(eq(locales.id, id))
      .limit(1);
    if (row) return itemUse('collection', slug, row.item);
  }
  return null;
}

async function itemUse(
  kind: 'collection' | 'global',
  slug: string,
  id: string
): Promise<FileUse | null> {
  const config = (fieldConfigurations as any)[`${kind}s`]?.[slug];
  const main = tables.get(`${kind}_${slug}`);
  if (!config || !main || !id) return null;

  const [item] = await db.select().from(main).where(eq(main.id, id)).limit(1);
  if (!item || item.deleted_at) return null;

  // The default language's title when translated
  const title = (await labelsOf(kind, slug, [id])).get(id)?.title ?? null;

  const name = config.name?.singular ?? slug;
  if (kind === 'collection') {
    return { title: title || name, href: `/sailor/collections/${slug}/${id}` };
  }
  // A global with one set of values opens as a whole; others open the item
  const flat = config.dataType === 'flat' || !config.dataType;
  return flat
    ? { title: config.name?.plural ?? name, href: `/sailor/globals/${slug}` }
    : {
        title: title ? `${config.name?.plural ?? name}: ${title}` : name,
        href: `/sailor/globals/${slug}/${id}`
      };
}
