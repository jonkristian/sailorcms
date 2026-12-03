import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { sql } from 'drizzle-orm';
import { generateSQLiteDrizzleJson, generateSQLiteMigration } from 'drizzle-kit/api';
import * as schema from '../fixtures/project/src/lib/sailor/generated/schema';
import { fieldConfigurations } from '../fixtures/project/src/lib/sailor/generated/fields';
import { forwardRelations } from '../fixtures/project/src/lib/sailor/generated/relations';

export { schema, fieldConfigurations, forwardRelations };

let ddl: string[] | null = null;

/** Every statement needed to create the fixture schema, computed once. */
async function fixtureDdl(): Promise<string[]> {
  if (!ddl) {
    const empty = await generateSQLiteDrizzleJson({});
    const current = await generateSQLiteDrizzleJson(schema as Record<string, unknown>);
    ddl = await generateSQLiteMigration(empty as never, current as never);
  }
  return ddl;
}

/** A fresh in-memory database with the fixture schema applied. */
export async function createFixtureDb() {
  const db = drizzle(createClient({ url: ':memory:' }), { schema });
  for (const statement of await fixtureDdl()) await db.run(sql.raw(statement));
  return db;
}

export type FixtureDb = Awaited<ReturnType<typeof createFixtureDb>>;
