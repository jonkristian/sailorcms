// Rows that belong to a localized entity's translation but still point at its
// main row: arrays, files, junctions, blocks, tags and revisions all hang off
// the Owner, which for a localized entity is the `_locales` row.
//
// Shared by the i18n migrator (moving everything when an entity flips to
// `localized: true`) and doctor (finding and repairing what an earlier flip
// left behind).

import path from 'path';
import { sql } from 'drizzle-orm';
import { loadTemplates, typescriptImporter } from './templates.js';

let modules = null;

/**
 * The storage module and effectiveFields, from the package source. They're
 * TypeScript with extensionless imports, so under plain Node they load through
 * tsx (which drizzle-kit brings along).
 */
async function contentModules() {
  if (!modules) {
    const pkgRoot = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..');
    const content = path.join(pkgRoot, 'src', 'lib', 'sailor', 'core', 'content');
    const load = await typescriptImporter();
    const storage = await load(path.join(content, 'storage.ts'));
    const { effectiveFields } = await load(path.join(content, 'effective-fields.ts'));
    modules = { storage, effectiveFields };
  }
  return modules;
}

async function tableExists(db, name) {
  const r = await db.run(
    sql`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ${name}`
  );
  return (r.rows || []).length > 0;
}

async function columnsOf(db, name) {
  const r = await db.run(sql.raw(`PRAGMA table_info("${name}")`));
  return (r.rows || []).map((row) => row.name);
}

/**
 * Every table holding rows keyed on this entity's Owner, as
 * `{ table, column, scope?, keep? }`. `scope` narrows a shared table to this
 * entity; `keep` marks rows that are history and always move rather than
 * being dropped as stale.
 *
 * `skipJunctions` leaves junctions out, for localized globals whose main-row
 * edges doctor's anchor check copies to every translation instead.
 */
export async function ownerTables(db, kind, slug, template, { skipJunctions = false } = {}) {
  const { storage, effectiveFields } = await contentModules();
  const fields = effectiveFields(kind, template);
  const targets = storage
    .ownedTables(kind, slug, fields)
    .filter((t) => !(skipJunctions && t.storage === 'junction'))
    .map(({ table, column }) => ({ table, column }));

  // Blocks attach to collection items through `collection_id`
  if (kind === 'collection' && template.options?.blocks) {
    const r = await db.run(sql`SELECT name FROM sqlite_master WHERE type = 'table'`);
    for (const { name } of r.rows || []) {
      if (!String(name).startsWith('block_')) continue;
      if ((await columnsOf(db, name)).includes('collection_id')) {
        targets.push({ table: name, column: 'collection_id' });
      }
    }
  }

  targets.push({
    table: 'taggables',
    column: 'taggable_id',
    scope: ['taggable_type', storage.taggableType(kind, slug)]
  });
  targets.push({
    table: 'revisions',
    column: 'entity_id',
    scope: ['entity_type', `${kind}:${slug}`],
    keep: true
  });

  const out = [];
  for (const target of targets) {
    if (await tableExists(db, target.table)) out.push(target);
  }
  return out;
}

/** Main id → its translation id in `locale`. */
async function translationIds(db, kind, slug, locale) {
  const { storage } = await contentModules();
  const locales = storage.localesTable(kind, slug);
  if (!(await tableExists(db, locales))) return new Map();
  const fk = storage.localesForeignKey(slug);
  const r = await db.run(
    sql`SELECT ${sql.identifier(fk)} AS main_id, id FROM ${sql.identifier(locales)} WHERE locale = ${locale}`
  );
  return new Map((r.rows || []).map((row) => [row.main_id, row.id]));
}

const scoped = (target) =>
  target.scope ? sql` AND ${sql.identifier(target.scope[0])} = ${target.scope[1]}` : sql``;

/**
 * Count rows still on a main row that has a translation in `locale`, per
 * table. Returns `[{ table, count }]` for tables with any.
 */
export async function countOnMain(db, kind, slug, template, locale, options) {
  const ids = [...(await translationIds(db, kind, slug, locale)).keys()];
  if (ids.length === 0) return [];
  const out = [];
  for (const target of await ownerTables(db, kind, slug, template, options)) {
    const r = await db.run(
      sql`SELECT COUNT(*) AS n FROM ${sql.identifier(target.table)}
          WHERE ${sql.identifier(target.column)} IN (${sql.join(
            ids.map((id) => sql`${id}`),
            sql`, `
          )})${scoped(target)}`
    );
    const count = Number(r.rows?.[0]?.n) || 0;
    if (count > 0) out.push({ table: target.table, count });
  }
  return out;
}

/**
 * Move owned rows from one Owner to another, `[from, to]` per pair. Where the
 * new Owner already has rows of its own in a table, they're newer, so the old
 * Owner's are dropped instead (history is always moved). Returns the number of
 * rows moved or dropped.
 */
async function moveOwned(db, kind, slug, template, pairs, options) {
  let touched = 0;
  for (const target of await ownerTables(db, kind, slug, template, options)) {
    const table = sql.identifier(target.table);
    const column = sql.identifier(target.column);
    for (const [from, to] of pairs) {
      const onFrom = await db.run(
        sql`SELECT COUNT(*) AS n FROM ${table} WHERE ${column} = ${from}${scoped(target)}`
      );
      if (!Number(onFrom.rows?.[0]?.n)) continue;
      const onTo = await db.run(
        sql`SELECT COUNT(*) AS n FROM ${table} WHERE ${column} = ${to}${scoped(target)}`
      );
      const r =
        !target.keep && Number(onTo.rows?.[0]?.n) > 0
          ? await db.run(sql`DELETE FROM ${table} WHERE ${column} = ${from}${scoped(target)}`)
          : await db.run(
              sql`UPDATE ${table} SET ${column} = ${to} WHERE ${column} = ${from}${scoped(target)}`
            );
      touched += Number(r.rowsAffected ?? 0);
    }
  }
  return touched;
}

/** Move rows from main rows onto their translation in `locale`. */
export async function moveToTranslation(db, kind, slug, template, locale, options) {
  const translations = await translationIds(db, kind, slug, locale);
  return moveOwned(db, kind, slug, template, [...translations], options);
}

/** Move rows from translations back onto their main row, `[translationId, mainId]` per pair. */
export async function moveToMain(db, kind, slug, template, pairs) {
  return moveOwned(db, kind, slug, template, pairs);
}

const idList = (ids) =>
  sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `
  );

/**
 * Delete array rows keyed `column IN ids` from `tableName`, with the nested
 * arrays and files below them.
 */
async function deleteRowsUnder(db, tableName, props, column, ids) {
  if (ids.length === 0 || !(await tableExists(db, tableName))) return;
  const { storage } = await contentModules();
  const r = await db.run(
    sql`SELECT id FROM ${sql.identifier(tableName)} WHERE ${sql.identifier(column)} IN (${idList(ids)})`
  );
  const rowIds = (r.rows || []).map((row) => row.id);
  if (rowIds.length === 0) return;
  for (const [prop, field] of Object.entries(props || {})) {
    const child = storage.childTable(tableName, prop);
    const kind = storage.storageKind(field);
    if (kind === 'array') {
      await deleteRowsUnder(db, child, field.items?.properties, 'parent_id', rowIds);
    } else if (kind === 'file' && (await tableExists(db, child))) {
      await db.run(
        sql`DELETE FROM ${sql.identifier(child)} WHERE parent_id IN (${idList(rowIds)})`
      );
    }
  }
  await db.run(sql`DELETE FROM ${sql.identifier(tableName)} WHERE id IN (${idList(rowIds)})`);
}

/**
 * Delete everything owned by `ownerIds` (an entity's Owners): arrays with
 * their nested rows and files, file links, junction edges, blocks with all of
 * theirs, block groups, tags and revisions. The Owner rows themselves stay.
 * `blocks` maps block slugs to their templates.
 */
export async function deleteOwned(db, kind, slug, template, ownerIds, blocks = {}) {
  if (ownerIds.length === 0) return;
  const { storage, effectiveFields } = await contentModules();
  const main = storage.mainTable(kind, slug);
  const fields = effectiveFields(kind, template);

  for (const [name, field] of Object.entries(fields)) {
    const storageKind = storage.storageKind(field);
    if (storageKind === 'array') {
      await deleteRowsUnder(
        db,
        storage.childTable(main, name),
        field.items?.properties,
        storage.ownerColumn(kind),
        ownerIds
      );
    } else if (storageKind === 'file') {
      const table = storage.childTable(main, name);
      if (await tableExists(db, table)) {
        await db.run(
          sql`DELETE FROM ${sql.identifier(table)} WHERE parent_id IN (${idList(ownerIds)})`
        );
      }
    } else if (storageKind === 'junction') {
      const table = storage.junctionTable(slug, name, field);
      if (await tableExists(db, table)) {
        await db.run(
          sql`DELETE FROM ${sql.identifier(table)} WHERE ${sql.identifier(storage.ownerColumn(kind))} IN (${idList(ownerIds)})`
        );
      }
    }
  }

  if (kind === 'collection') {
    for (const [blockSlug, blockTemplate] of Object.entries(blocks)) {
      const table = storage.mainTable('block', blockSlug);
      if (!(await tableExists(db, table))) continue;
      if (!(await columnsOf(db, table)).includes('collection_id')) continue;
      const r = await db.run(
        sql`SELECT id FROM ${sql.identifier(table)} WHERE collection_id IN (${idList(ownerIds)})`
      );
      const blockIds = (r.rows || []).map((row) => row.id);
      await deleteOwned(db, 'block', blockSlug, blockTemplate, blockIds);
      if (blockIds.length) {
        await db.run(sql`DELETE FROM ${sql.identifier(table)} WHERE id IN (${idList(blockIds)})`);
      }
    }
    if (await tableExists(db, 'block_groups')) {
      await db.run(sql`DELETE FROM block_groups WHERE collection_id IN (${idList(ownerIds)})`);
    }
  }

  if (await tableExists(db, 'taggables')) {
    await db.run(
      sql`DELETE FROM taggables WHERE taggable_type = ${storage.taggableType(kind, slug)} AND taggable_id IN (${idList(ownerIds)})`
    );
  }
  if (kind !== 'block' && (await tableExists(db, 'revisions'))) {
    await db.run(
      sql`DELETE FROM revisions WHERE entity_type = ${`${kind}:${slug}`} AND entity_id IN (${idList(ownerIds)})`
    );
  }
}

/** Every block template in the project, by slug. */
export async function loadBlockTemplates(targetDir) {
  return (await loadTemplates(targetDir)).blocks;
}

const isBlockTable = (name) => String(name).startsWith('block_');

/** SQL listing every Owner id of an entity: its main rows and translations. */
async function ownerIdsSql(db, kind, slug) {
  const { storage } = await contentModules();
  const main = storage.mainTable(kind, slug);
  if (!(await tableExists(db, main))) return null;
  const locales = storage.localesTable(kind, slug);
  return (await tableExists(db, locales))
    ? sql`SELECT id FROM ${sql.identifier(main)} UNION SELECT id FROM ${sql.identifier(locales)}`
    : sql`SELECT id FROM ${sql.identifier(main)}`;
}

/**
 * Child rows whose Owner no longer exists, per entity: arrays, files,
 * junction edges, tags and revisions of deleted collections and globals, and
 * blocks and block groups of deleted collection items. Each entry is
 * `{ kind, slug, template, ids, tables: [{ table, count }] }`; `ids` are the
 * missing Owners (or, for blocks and groups, the orphaned rows themselves).
 */
export async function findOrphanedChildren(db, templates) {
  const { storage } = await contentModules();
  const found = [];
  const collectionOwners = [];

  for (const [kind, group] of [
    ['collection', templates.collections],
    ['global', templates.globals]
  ]) {
    for (const [slug, template] of Object.entries(group ?? {})) {
      const owners = await ownerIdsSql(db, kind, slug);
      if (!owners) continue;
      if (kind === 'collection') collectionOwners.push(owners);

      const ids = new Set();
      const tables = [];
      for (const target of await ownerTables(db, kind, slug, template)) {
        if (isBlockTable(target.table)) continue; // checked against every collection below
        const column = sql.identifier(target.column);
        const r = await db.run(
          sql`SELECT ${column} AS id, COUNT(*) AS n FROM ${sql.identifier(target.table)}
              WHERE ${column} NOT IN (${owners})${scoped(target)} GROUP BY ${column}`
        );
        let count = 0;
        for (const row of r.rows || []) {
          ids.add(row.id);
          count += Number(row.n);
        }
        if (count > 0) tables.push({ table: target.table, count });
      }
      if (tables.length) found.push({ kind, slug, template, ids: [...ids], tables });
    }
  }

  // Blocks and block groups hang off collection items of any collection
  if (collectionOwners.length) {
    const anyOwner = sql.join(collectionOwners, sql` UNION `);
    const orphanRows = async (table) => {
      const r = await db.run(
        sql`SELECT id FROM ${sql.identifier(table)} WHERE collection_id NOT IN (${anyOwner})`
      );
      return (r.rows || []).map((row) => row.id);
    };
    for (const [slug, template] of Object.entries(templates.blocks ?? {})) {
      const table = storage.mainTable('block', slug);
      if (!(await tableExists(db, table))) continue;
      if (!(await columnsOf(db, table)).includes('collection_id')) continue;
      const ids = await orphanRows(table);
      if (ids.length)
        found.push({ kind: 'block', slug, template, ids, tables: [{ table, count: ids.length }] });
    }
    if (await tableExists(db, 'block_groups')) {
      const ids = await orphanRows('block_groups');
      if (ids.length) {
        found.push({
          kind: 'block-group',
          slug: 'groups',
          ids,
          tables: [{ table: 'block_groups', count: ids.length }]
        });
      }
    }
  }
  return found;
}

/** Delete what `findOrphanedChildren` found, with everything below it. */
export async function deleteOrphanedChildren(db, found, blocks = {}) {
  const { storage } = await contentModules();
  for (const entry of found) {
    if (entry.ids.length === 0) continue;
    if (entry.kind === 'block-group') {
      await db.run(sql`DELETE FROM block_groups WHERE id IN (${idList(entry.ids)})`);
    } else if (entry.kind === 'block') {
      await deleteOwned(db, 'block', entry.slug, entry.template, entry.ids);
      await db.run(
        sql`DELETE FROM ${sql.identifier(storage.mainTable('block', entry.slug))} WHERE id IN (${idList(entry.ids)})`
      );
    } else {
      await deleteOwned(db, entry.kind, entry.slug, entry.template, entry.ids, blocks);
    }
  }
}
