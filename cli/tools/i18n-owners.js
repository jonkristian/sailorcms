// Rows that belong to a localized entity's translation but still point at its
// main row: arrays, files, junctions, blocks, tags and revisions all hang off
// the Owner, which for a localized entity is the `_locales` row.
//
// Shared by the i18n migrator (moving everything when an entity flips to
// `localized: true`) and doctor (finding and repairing what an earlier flip
// left behind).

import path from 'path';
import { pathToFileURL } from 'url';
import { sql } from 'drizzle-orm';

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

async function typescriptImporter() {
  if (process.versions.bun || process.env.TSX) {
    return (file) => import(pathToFileURL(file).href);
  }
  const { tsImport } = await import('tsx/esm/api');
  return (file) => tsImport(pathToFileURL(file).href, import.meta.url);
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
 * Move rows from main rows onto their translation in `locale`. Where that
 * translation already has rows of its own in a table, they're newer than the
 * main row's, so the main row's are dropped instead (history is always moved).
 * Returns the number of rows moved or dropped.
 */
export async function moveToTranslation(db, kind, slug, template, locale, options) {
  const translations = await translationIds(db, kind, slug, locale);
  if (translations.size === 0) return 0;
  let touched = 0;
  for (const target of await ownerTables(db, kind, slug, template, options)) {
    const table = sql.identifier(target.table);
    const column = sql.identifier(target.column);
    for (const [mainId, translationId] of translations) {
      const onMain = await db.run(
        sql`SELECT COUNT(*) AS n FROM ${table} WHERE ${column} = ${mainId}${scoped(target)}`
      );
      if (!Number(onMain.rows?.[0]?.n)) continue;
      const onTranslation = await db.run(
        sql`SELECT COUNT(*) AS n FROM ${table} WHERE ${column} = ${translationId}${scoped(target)}`
      );
      const r =
        !target.keep && Number(onTranslation.rows?.[0]?.n) > 0
          ? await db.run(sql`DELETE FROM ${table} WHERE ${column} = ${mainId}${scoped(target)}`)
          : await db.run(
              sql`UPDATE ${table} SET ${column} = ${translationId} WHERE ${column} = ${mainId}${scoped(target)}`
            );
      touched += Number(r.rowsAffected ?? 0);
    }
  }
  return touched;
}
