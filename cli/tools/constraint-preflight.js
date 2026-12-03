// Before `db:update` applies migrations: find rows the new schema's
// constraints would reject. SQLite applies a new NOT NULL or UNIQUE by
// rebuilding the table, and a single offending row fails the rebuild halfway
// through with a bare SQLite error. Finding them first lets `db:update` stop
// before touching anything and say which rows to fix.
//
// SQLite/libsql only; Postgres is skipped like the other CLI data tools.

import path from 'path';
import { existsSync } from 'fs';
import { sql } from 'drizzle-orm';
import { getTableConfig, SQLiteTable } from 'drizzle-orm/sqlite-core';
import { loadConsumerEnv } from '../utils.js';
import { typescriptImporter } from './templates.js';

async function openClient(targetDir) {
  await loadConsumerEnv(targetDir);
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl || dbUrl.startsWith('postgres')) return null;
  const { createClient } = await import('@libsql/client');
  const { drizzle } = await import('drizzle-orm/libsql');
  const url = dbUrl.startsWith('file:') || dbUrl.startsWith('libsql:') ? dbUrl : `file:${dbUrl}`;
  return drizzle(createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN, timeout: 3000 }));
}

const rowsOf = (result) => result.rows || [];

async function columnsIn(db, table) {
  const info = rowsOf(await db.run(sql.raw(`PRAGMA table_info("${table}")`)));
  return new Map(info.map((row) => [row.name, { notNull: Number(row.notnull) === 1 }]));
}

/** Columns with a single-column unique index in the database. */
async function uniqueColumnsIn(db, table) {
  const out = new Set();
  for (const index of rowsOf(await db.run(sql.raw(`PRAGMA index_list("${table}")`)))) {
    if (Number(index.unique) !== 1) continue;
    const columns = rowsOf(await db.run(sql.raw(`PRAGMA index_info("${index.name}")`)));
    if (columns.length === 1) out.add(columns[0].name);
  }
  return out;
}

async function count(db, query) {
  return Number(rowsOf(await db.run(query))[0]?.n ?? 0);
}

/**
 * Rows the generated schema's constraints would reject, as
 * `{ table, column, problem, rows }`. Empty when there are none, or when the
 * database or generated schema isn't there yet.
 */
export async function findConstraintConflicts(targetDir) {
  const schemaPath = path.join(targetDir, 'src', 'lib', 'sailor', 'generated', 'schema.ts');
  if (!existsSync(schemaPath)) return [];
  const db = await openClient(targetDir);
  if (!db) return [];

  const load = await typescriptImporter();
  const schema = await load(schemaPath);
  const conflicts = [];

  for (const value of Object.values(schema)) {
    if (!(value instanceof SQLiteTable) && !value?.[Symbol.for('drizzle:IsDrizzleTable')]) continue;
    let config;
    try {
      config = getTableConfig(value);
    } catch {
      continue;
    }
    const table = config.name;
    const existing = await columnsIn(db, table);
    if (existing.size === 0) continue; // a new table starts empty

    const quoted = sql.identifier(table);
    const total = await count(db, sql`SELECT COUNT(*) AS n FROM ${quoted}`);
    if (total === 0) continue;
    const unique = await uniqueColumnsIn(db, table);

    for (const column of config.columns) {
      const current = existing.get(column.name);
      const name = sql.identifier(column.name);

      if (!current) {
        // A new column on a populated table needs a value for every row
        if (column.notNull && column.default === undefined) {
          conflicts.push({
            table,
            column: column.name,
            problem: 'new required column',
            rows: total
          });
        }
        continue;
      }
      if (column.notNull && !current.notNull) {
        const empty = await count(
          db,
          sql`SELECT COUNT(*) AS n FROM ${quoted} WHERE ${name} IS NULL`
        );
        if (empty > 0)
          conflicts.push({ table, column: column.name, problem: 'empty', rows: empty });
      }
      if (column.isUnique && !unique.has(column.name)) {
        const duplicated = await count(
          db,
          sql`SELECT COALESCE(SUM(n), 0) AS n FROM (
                SELECT COUNT(*) AS n FROM ${quoted}
                WHERE ${name} IS NOT NULL GROUP BY ${name} HAVING COUNT(*) > 1
              )`
        );
        if (duplicated > 0) {
          conflicts.push({ table, column: column.name, problem: 'duplicated', rows: duplicated });
        }
      }
    }
  }
  return conflicts;
}

/** Print conflicts the way `db:update` reports them. */
export function printConstraintConflicts(conflicts) {
  console.error(
    '❌ The schema change needs values these rows are missing, so nothing was applied:'
  );
  for (const c of conflicts) {
    const what =
      c.problem === 'empty'
        ? `${c.rows} row(s) with an empty '${c.column}', which is now required`
        : c.problem === 'duplicated'
          ? `${c.rows} row(s) sharing a '${c.column}', which is now unique`
          : `'${c.column}' is a new required column without a default, and the table has ${c.rows} row(s)`;
    console.error(`  • ${c.table}: ${what}`);
  }
  console.error(
    '   Fill in or fix those rows (or relax the field in its template), then run db:update again.'
  );
}
