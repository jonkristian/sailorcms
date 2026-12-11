// Database update tool
import {
  generateSchema,
  ensureDbDir,
  ensureDrizzleScaffold,
  runMigrations,
  stripLegacyDbScripts
} from '../utils.js';
import {
  detectLocalizedMigrations,
  detectUnlocalizeMigrations,
  printPendingMigrations
} from './db-localize-detector.js';
import { defaultLocaleOf, runI18nMigrations, runUnlocalizeMigrations } from './db-i18n-migrator.js';
import { execSync } from 'child_process';
import { findConstraintConflicts, printConstraintConflicts } from './constraint-preflight.js';
import { existsSync } from 'fs';
import fs from 'fs-extra';
import path from 'path';
import { RETIRED_CORE_TABLES } from './generator/core/core.js';

/** The tables in drizzle's latest snapshot: what the migrations so far add up to. Null before the first. */
async function snapshotTables(targetDir) {
  const journalPath = path.join(targetDir, 'drizzle', 'meta', '_journal.json');
  if (!(await fs.pathExists(journalPath))) return null;
  const { entries = [] } = await fs.readJson(journalPath);
  const last = entries[entries.length - 1];
  if (!last) return null;
  const snapshotPath = path.join(
    targetDir,
    'drizzle',
    'meta',
    `${String(last.idx).padStart(4, '0')}_snapshot.json`
  );
  if (!(await fs.pathExists(snapshotPath))) return null;
  const { tables = {} } = await fs.readJson(snapshotPath);
  return new Set(Object.values(tables).map((table) => table.name));
}

/** The tables the generated schema declares. */
async function schemaTables(targetDir) {
  const schema = await fs.readFile(
    path.join(targetDir, 'src', 'lib', 'sailor', 'generated', 'schema.ts'),
    'utf8'
  );
  return new Set([...schema.matchAll(/(?:sqlite|pg)Table\(\s*'([^']+)'/g)].map((m) => m[1]));
}

/**
 * Write the migration for the generated schema. drizzle-kit reports success
 * even when it could not ask a question it needed answered (in CI, a script or
 * an agent's shell), and writes nothing; so check that its snapshot now has the
 * schema's tables, and stop with the reason when it doesn't.
 */
async function generateMigration(targetDir) {
  execSync('npx drizzle-kit generate --config=drizzle.config.ts', {
    cwd: targetDir,
    stdio: 'inherit'
  });
  const [snapshot, schema] = await Promise.all([
    snapshotTables(targetDir),
    schemaTables(targetDir)
  ]);
  const missing = [...schema].filter((name) => !snapshot?.has(name));
  const extra = snapshot ? [...snapshot].filter((name) => !schema.has(name)) : [];
  if (missing.length === 0 && extra.length === 0) return;
  const interactive = process.stdin.isTTY && process.stdout.isTTY;
  throw new Error(
    [
      'drizzle-kit did not write a migration for this schema.',
      missing.length ? `  Not yet in the migrations: ${missing.join(', ')}` : '',
      extra.length ? `  Still in the migrations: ${extra.join(', ')}` : '',
      interactive
        ? '  Check its output above, then run `npx sailor db:update` again.'
        : '  It needs to ask whether a table or column was renamed, which takes a terminal. Run `npx sailor db:update` in a terminal and answer there.',
      '  The database is unchanged.'
    ]
      .filter(Boolean)
      .join('\n')
  );
}

/**
 * When the project still has a retired core table and new tables arrive in
 * the same update, add the new tables first, with the retired one put back,
 * so the drop that follows is a step of its own and drizzle-kit never asks
 * whether one was renamed to the other.
 */
async function addBeforeRetiring(targetDir) {
  const snapshot = await snapshotTables(targetDir);
  if (!snapshot) return;
  const schema = await schemaTables(targetDir);
  const retiring = RETIRED_CORE_TABLES.filter((name) => snapshot.has(name) && !schema.has(name));
  const adding = [...schema].filter((name) => !snapshot.has(name));
  if (retiring.length === 0 || adding.length === 0) return;
  console.log(`Adding ${adding.join(', ')} before dropping ${retiring.join(', ')}…`);
  process.env.SAILOR_KEEP_RETIRED = retiring.join(',');
  try {
    await generateSchema(targetDir);
    await generateMigration(targetDir);
    await migrateChecked(targetDir);
  } finally {
    delete process.env.SAILOR_KEEP_RETIRED;
  }
  await generateSchema(targetDir);
}

/** Apply pending migrations, unless rows would break the new constraints. */
async function migrateChecked(targetDir) {
  const conflicts = await findConstraintConflicts(targetDir);
  if (conflicts.length > 0) {
    printConstraintConflicts(conflicts);
    process.exit(1);
  }
  await runMigrations(targetDir);
}

export function registerDbUpdate(program) {
  program
    .command('db:update')
    .description('Update local database schema from template changes')
    .option(
      '--discard-translations',
      'When turning localization off, delete the translations that are not kept'
    )
    .action(async (options) => {
      try {
        const targetDir = process.cwd();

        const packageJsonPath = path.join(targetDir, 'package.json');
        if (!(await fs.pathExists(packageJsonPath))) {
          console.error(
            '❌ No package.json found. Please run this command in a SvelteKit project.'
          );
          process.exit(1);
        }

        const sailorDir = path.join(targetDir, 'src', 'lib', 'sailor');
        if (!(await fs.pathExists(sailorDir))) {
          console.error('❌ Sailor CMS not found. Please run "npx sailor core:init" first.');
          process.exit(1);
        }

        console.log('Updating database schema from templates...');

        const removedLegacyScripts = await stripLegacyDbScripts(targetDir);
        if (removedLegacyScripts.length > 0) {
          console.log(`Removed legacy package.json script(s): ${removedLegacyScripts.join(', ')}`);
        }

        // Ensure the local SQLite parent directory exists before handing off
        // to drizzle-kit. No-op for remote Turso / Postgres.
        await ensureDbDir(targetDir);

        // Self-heal drizzle.config.ts and drizzle/meta/_journal.json if the
        // user wiped `drizzle/` (and the config) for a clean rebuild. Both
        // files are recoverable from the package source, so there's no
        // reason to bounce them back to `core:init`.
        const restored = await ensureDrizzleScaffold(targetDir);
        if (restored.length > 0) {
          console.log(`Restored missing scaffold: ${restored.join(', ')}`);
        }

        // Capture entities that just flipped to `localized: true` but don't
        // yet have a `_locales` sibling. These need the transitional schema
        // shape (relaxed full main + _locales) emitted in phase 1 so the
        // data-copy migrator has main columns to read from; phase 2 then
        // drops the now-vestigial columns via a regular drizzle migration.
        const pendingLocalizations = await detectLocalizedMigrations(targetDir);
        if (pendingLocalizations && pendingLocalizations.length > 0) {
          printPendingMigrations(pendingLocalizations);
        }

        // Entities that dropped `localized: true` but still have `_locales`.
        // Each item keeps one translation; deleting the rest needs consent.
        const pendingUnlocalize =
          (await detectUnlocalizeMigrations(targetDir, await defaultLocaleOf(targetDir))) ?? [];
        const discarding = pendingUnlocalize.flatMap((m) =>
          Object.entries(m.discarded).map(
            ([locale, ids]) =>
              `  • ${`${m.kind}:${m.slug}`.padEnd(32)} ${ids.length} '${locale}' translation(s)`
          )
        );
        if (discarding.length > 0 && !options.discardTranslations) {
          console.error(
            '❌ Turning localization off keeps one translation per item, so these would be deleted:'
          );
          console.error(discarding.join('\n'));
          console.error(
            '   Back up first (`npx sailor db:backup`), then re-run with --discard-translations, or set `localized: true` back.'
          );
          process.exit(1);
        }
        const flipping = [...(pendingLocalizations ?? []), ...pendingUnlocalize];

        // ── Phase 1: transitional shape + data copy (only if flipping) ────
        // Skipped entirely in steady state — no flips means no phase 1 work.
        if (flipping.length > 0) {
          const transitionalSlugs = flipping.map((m) => m.slug).join(',');
          process.env.SAILOR_TRANSITIONAL_LOCALIZED = transitionalSlugs;
          try {
            console.log('Phase 1/2: applying transitional schema for flipping entities…');
            await generateSchema(targetDir);
            await generateMigration(targetDir);
            await migrateChecked(targetDir);
            // _locales now exists with relaxed-full main still intact — copy
            // main rows over and re-point child tables. Idempotent.
            await runI18nMigrations(targetDir, pendingLocalizations);
            await runUnlocalizeMigrations(targetDir, pendingUnlocalize);
          } finally {
            delete process.env.SAILOR_TRANSITIONAL_LOCALIZED;
          }
          console.log('Phase 2/2: applying steady-state schema (drops vestigial cols)…');
        }

        // ── Phase 2: steady-state schema (identity-only main for localized) ─
        // Always runs. For entities that just went through phase 1, drizzle
        // sees a DROP COLUMN diff and applies it normally (recorded in
        // __drizzle_migrations — no drift, no doctor --fix needed). For
        // already-steady entities, drizzle-kit produces no migration.
        await generateSchema(targetDir);
        await addBeforeRetiring(targetDir);
        await generateMigration(targetDir);
        await migrateChecked(targetDir);

        const pkgSeeder = path.join(
          targetDir,
          'node_modules',
          'sailorcms',
          'cli',
          'tools',
          'db-seed.js'
        );
        const localSeeder = path.join(
          path.dirname(new URL(import.meta.url).pathname),
          'db-seed.js'
        );
        const seederPath = existsSync(pkgSeeder) ? pkgSeeder : localSeeder;

        const hasTypeScriptTemplates = existsSync(
          path.join(targetDir, 'src', 'lib', 'sailor', 'templates', 'blocks', 'index.ts')
        );
        const executor = hasTypeScriptTemplates ? 'npx tsx' : 'node';

        execSync(`${executor} ${seederPath}`, { cwd: targetDir, stdio: 'inherit' });

        console.log('✅ Generated files and CMS registry refreshed successfully!');
      } catch (error) {
        console.error('❌ Error updating database schema:', error.message);
        process.exit(1);
      }
    });
}
