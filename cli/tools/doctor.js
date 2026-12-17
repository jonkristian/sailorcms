// Sailor doctor — diagnose common consumer-side setup issues.
//
// Each check is a small async function that takes targetDir and returns:
//   { id, label, ok, message, fixable, fix? }
// Fixes are pure side-effects with no return value; they only run when the
// user passes --fix. Reports are read-only by default.
import fs from 'fs-extra';
import path from 'path';
import { existsSync } from 'fs';
import { pathToFileURL } from 'url';
import { sql } from 'drizzle-orm';
import {
  ENV_ENTRY_HINT,
  ensureEnvEntry,
  patchEnvEntry,
  patchViteConfig,
  dedupeNestedSvelteDeps,
  dedupeNestedSailorcmsDeps,
  pruneNested,
  stripLegacyDbScripts,
  isCorePackage,
  loadConsumerEnv,
  createConsumerLibsqlClient,
  SAILOR_DIRS_RESOLVED_VIA_PACKAGE,
  COMPONENT_DIRS_RESOLVED_VIA_PACKAGE
} from '../utils.js';
import {
  LEGACY_SVELTE_CONFIG_HINT,
  migrateLegacySvelteConfig,
  migrateSvelteConfigContent,
  ensureTsconfig,
  scanKit2Leftovers
} from '../kit3.js';
import { runAccountIssuerRepair, runCredentialAccountIdRepair } from './db-repair-accounts.js';
import {
  countOnMain,
  deleteOrphanedChildren,
  findOrphanedChildren,
  moveToTranslation
} from './i18n-owners.js';
import { loadTemplates } from './templates.js';
import { clearStaleCrops, findStaleCrops } from './file-crops.js';

const SOURCE_EXTS = new Set(['.svelte', '.ts', '.js', '.tsx', '.jsx', '.mjs', '.cjs']);

async function walkSourceFiles(rootDir, onFile) {
  if (!(await fs.pathExists(rootDir))) return;
  const entries = await fs.readdir(rootDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    if (entry.name === 'node_modules') continue;
    const full = path.join(rootDir, entry.name);
    if (entry.isDirectory()) {
      await walkSourceFiles(full, onFile);
      continue;
    }
    if (!SOURCE_EXTS.has(path.extname(entry.name))) continue;
    await onFile(full);
  }
}

function buildStaleImportPatterns() {
  // The migrated subtree paths a consumer might still have in user-owned
  // scaffold files (hooks.server.ts, (site)/* routes, customized templates,
  // root configs like drizzle.config.ts). Each entry: [needle, replacement]
  const patterns = [];
  for (const dir of SAILOR_DIRS_RESOLVED_VIA_PACKAGE) {
    patterns.push([`$sailor/${dir}/`, `sailorcms/${dir}/`]);
    patterns.push([`$lib/sailor/${dir}/`, `sailorcms/${dir}/`]);
    // Older scaffolds (e.g. drizzle.config.ts) used the relative form into
    // src/lib/sailor; that path no longer resolves once the subtree migrates.
    patterns.push([`./src/lib/sailor/${dir}/`, `sailorcms/${dir}/`]);
  }
  for (const dir of COMPONENT_DIRS_RESOLVED_VIA_PACKAGE) {
    patterns.push([`$lib/components/${dir}/`, `sailorcms/components/${dir}/`]);
    patterns.push([`./src/lib/components/${dir}/`, `sailorcms/components/${dir}/`]);
  }
  return patterns;
}

// Extra root-level files outside `src/` that may carry stale imports —
// drizzle.config.ts is the only common case today.
const EXTRA_ROOT_FILES = ['drizzle.config.ts'];

async function checkStaleMigratedImports(targetDir) {
  const srcDir = path.join(targetDir, 'src');
  const patterns = buildStaleImportPatterns();
  const hits = []; // { file, line, lineText, needle }

  const inspect = async (full) => {
    const content = await fs.readFile(full, 'utf8');
    let earliestPattern = null;
    for (const [needle] of patterns) {
      if (content.includes(needle)) {
        earliestPattern = needle;
        break;
      }
    }
    if (!earliestPattern) return;
    const lines = content.split('\n');
    let inBlockComment = false;
    for (let i = 0; i < lines.length; i++) {
      // Skip comments. Docblocks routinely show the very import they are
      // documenting — `drizzle-config.ts` explains how a consumer wires it up
      // by quoting the import — and flagging those sends people to rewrite
      // prose that was already correct.
      const trimmed = lines[i].trim();
      const opensBlock = trimmed.includes('/*');
      const closesBlock = trimmed.includes('*/');
      const wasInBlock = inBlockComment;
      if (opensBlock && !closesBlock) inBlockComment = true;
      else if (closesBlock) inBlockComment = false;
      if (wasInBlock || opensBlock || trimmed.startsWith('*') || trimmed.startsWith('//')) continue;

      for (const [needle] of patterns) {
        if (lines[i].includes(needle)) {
          hits.push({
            file: path.relative(targetDir, full),
            line: i + 1,
            lineText: lines[i].trim(),
            needle
          });
          break;
        }
      }
    }
  };

  await walkSourceFiles(srcDir, inspect);
  for (const rel of EXTRA_ROOT_FILES) {
    const full = path.join(targetDir, rel);
    if (await fs.pathExists(full)) await inspect(full);
  }

  if (hits.length === 0) {
    return {
      id: 'imports:stale',
      label: 'Stale migrated-subtree imports',
      ok: true,
      message: 'no stale $sailor/$lib references to migrated subtrees',
      fixable: false
    };
  }

  const fileCount = new Set(hits.map((h) => h.file)).size;
  const detail = hits.slice(0, 10).map((h) => `    ${h.file}:${h.line}  ${h.lineText}`);
  if (hits.length > 10) detail.push(`    … and ${hits.length - 10} more`);

  return {
    id: 'imports:stale',
    label: 'Stale migrated-subtree imports',
    ok: false,
    message: `${hits.length} reference(s) across ${fileCount} file(s) point at moved code\n${detail.join('\n')}`,
    fixable: true,
    fix: async () => {
      const touched = new Set();
      const rewrite = async (full) => {
        let content = await fs.readFile(full, 'utf8');
        let changed = false;
        for (const [needle, replacement] of patterns) {
          if (content.includes(needle)) {
            content = content.split(needle).join(replacement);
            changed = true;
          }
        }
        if (changed) {
          await fs.writeFile(full, content);
          touched.add(path.relative(targetDir, full));
        }
      };
      await walkSourceFiles(srcDir, rewrite);
      for (const rel of EXTRA_ROOT_FILES) {
        const full = path.join(targetDir, rel);
        if (await fs.pathExists(full)) await rewrite(full);
      }
      for (const f of touched) console.log(`  rewrote imports in ${f}`);
    }
  };
}

async function checkScaffoldRouteClash(targetDir) {
  const routesDir = path.join(targetDir, 'src', 'routes');
  const siteDir = path.join(routesDir, '(site)');
  const conflicts = [];
  if (await fs.pathExists(path.join(siteDir, '+page.svelte'))) {
    if (await fs.pathExists(path.join(routesDir, '+page.svelte'))) {
      conflicts.push('src/routes/+page.svelte');
    }
  }
  if (await fs.pathExists(path.join(siteDir, '+layout.svelte'))) {
    if (await fs.pathExists(path.join(routesDir, '+layout.svelte'))) {
      conflicts.push('src/routes/+layout.svelte');
    }
  }

  if (conflicts.length === 0) {
    return {
      id: 'routes:scaffold-clash',
      label: 'sv-create scaffold clash with (site)/',
      ok: true,
      message: 'no top-level scaffold conflicting with (site)/',
      fixable: false
    };
  }

  return {
    id: 'routes:scaffold-clash',
    label: 'sv-create scaffold clash with (site)/',
    ok: false,
    message: `top-level scaffold collides with (site)/ — SvelteKit can't generate a route table\n${conflicts.map((c) => `    ${c}`).join('\n')}`,
    fixable: true,
    fix: async () => {
      for (const rel of conflicts) {
        await fs.remove(path.join(targetDir, rel));
        console.log(`  removed ${rel}`);
      }
    }
  };
}

async function checkSvelteConfig(targetDir) {
  const legacy = path.join(targetDir, 'svelte.config.js');
  if (!(await fs.pathExists(legacy))) {
    return {
      id: 'config:svelte',
      label: 'No legacy svelte.config.js',
      ok: true,
      message: 'config lives in vite.config.ts',
      fixable: false
    };
  }
  const vite = ['vite.config.ts', 'vite.config.js']
    .map((f) => path.join(targetDir, f))
    .find((f) => existsSync(f));
  const dry = vite
    ? migrateSvelteConfigContent(await fs.readFile(legacy, 'utf8'), await fs.readFile(vite, 'utf8'))
    : { error: 'no vite.config found.' };
  return {
    id: 'config:svelte',
    label: 'No legacy svelte.config.js',
    ok: false,
    message: dry.error
      ? `${LEGACY_SVELTE_CONFIG_HINT}\n    Can't move it automatically: ${dry.error}`
      : `${LEGACY_SVELTE_CONFIG_HINT}\n    --fix moves it into ${path.basename(vite)} and keeps svelte.config.js.bak.`,
    fixable: !dry.error,
    fix: async () => {
      const { manual } = await migrateLegacySvelteConfig(targetDir);
      for (const m of manual) console.log(`  ⚠️  ${m.name}: ${m.hint}`);
    }
  };
}

async function checkTsconfig(targetDir) {
  const { applied, manual } = await ensureTsconfig(targetDir, { dryRun: true });
  const ok = applied.length === 0 && manual.length === 0;
  return {
    id: 'config:tsconfig',
    label: 'tsconfig.json extends $app/tsconfig',
    ok,
    message: ok
      ? 'tsconfig.json is set up for SvelteKit 3'
      : manual.length > 0
        ? manual[0].hint
        : `needs: ${applied.join(', ')}`,
    fixable: applied.length > 0,
    fix: async () => {
      await ensureTsconfig(targetDir);
    }
  };
}

async function checkKit2Leftovers(targetDir) {
  const { fixable, manual } = await scanKit2Leftovers(targetDir);
  const ok = manual.length === 0;
  return {
    id: 'kit3:leftovers',
    label: 'No SvelteKit 2 leftovers in app code',
    ok,
    message: ok
      ? 'no removed or moved SvelteKit 2 APIs in src/'
      : manual.map((m) => `${m.name}: ${m.hint}`).join('\n    '),
    fixable: fixable.length > 0,
    fix: async () => {
      const { manual: rest } = await scanKit2Leftovers(targetDir, { fix: true });
      for (const m of rest) console.log(`  ⚠️  ${m.name}: ${m.hint}`);
    }
  };
}

/** The top level of `interface <name> { … }` in `content`, nested blocks left out. */
function interfaceBody(content, name) {
  const start = content.search(new RegExp(`interface\\s+${name}\\s*\\{`));
  if (start === -1) return '';
  let depth = 0;
  let body = '';
  for (let i = content.indexOf('{', start); i < content.length; i++) {
    const char = content[i];
    if (char === '{' && depth++ > 0) continue;
    if (char === '}' && --depth === 0) break;
    if (depth === 1 && char !== '{') body += char;
  }
  return body;
}

/** The fields Sailor declares on `App.Locals` in src/lib/sailor/app.d.ts. */
const SAILOR_LOCALS = ['user', 'session', 'security', 'contentLocale', 'token'];

/**
 * A project's src/app.d.ts that declares Sailor's `App.Locals` fields again.
 * Older `core:init` copied them there; the copy goes stale as Sailor's change,
 * and conflicting declarations break the type check.
 */
async function checkAppLocals(targetDir) {
  const file = path.join(targetDir, 'src', 'app.d.ts');
  const content = existsSync(file) ? await fs.readFile(file, 'utf8') : '';
  const locals = interfaceBody(content, 'Locals');
  const repeated = SAILOR_LOCALS.filter((name) =>
    new RegExp(`^\\s*${name}\\??\\s*:`, 'm').test(locals)
  );
  const ok = repeated.length === 0;
  return {
    id: 'types:app-locals',
    label: "src/app.d.ts leaves Sailor's App.Locals to Sailor",
    ok,
    message: ok
      ? 'no Sailor fields declared again'
      : `src/app.d.ts declares ${repeated.join(', ')} on App.Locals, which src/lib/sailor/app.d.ts already does. Remove them (and any imports they need) and keep only your own fields.`,
    fixable: false
  };
}

const LAYOUT_FILES = ['+layout.server.ts', '+layout.ts', '+layout.server.js', '+layout.js'];
const TRAILING_SLASH = /export\s+const\s+trailingSlash\s*=\s*['"](\w+)['"]/;

/**
 * The site's top layout should set `trailingSlash = 'ignore'`: SvelteKit
 * otherwise answers a path ending in a slash with its own 308 before the
 * hook runs, so an old URL takes two hops to reach its redirect.
 */
async function checkTrailingSlash(targetDir) {
  const routesDir = path.join(targetDir, 'src', 'routes');
  const label = "site layout leaves trailing slashes to Sailor's hook";
  const layouts = [];
  for (const dir of [path.join(routesDir, '(site)'), routesDir]) {
    for (const name of LAYOUT_FILES) {
      const file = path.join(dir, name);
      if (existsSync(file)) layouts.push({ file, content: await fs.readFile(file, 'utf8') });
    }
  }
  const declared = layouts.find(({ content }) => TRAILING_SLASH.test(content));
  const value = declared?.content.match(TRAILING_SLASH)?.[1];
  const ok = value === 'ignore';
  const rel = (file) => path.relative(targetDir, file);
  const target = declared ?? layouts[0];
  return {
    id: 'routes:trailing-slash',
    label,
    ok,
    message: ok
      ? `${rel(declared.file)} sets trailingSlash = 'ignore'`
      : declared
        ? `${rel(declared.file)} sets trailingSlash = '${value}'. Sailor's site URLs have no trailing slash and its hook drops one itself; set it to 'ignore', or old URLs ending in a slash take two hops to their redirect.`
        : `No site layout sets trailingSlash = 'ignore', so old URLs ending in a slash take two hops to their redirect. Add export const trailingSlash = 'ignore'; to the top layout of your site routes.`,
    fixable: !ok && !declared && !!target,
    fix: async () => {
      const content = (await fs.readFile(target.file, 'utf8')).trimEnd();
      await fs.writeFile(
        target.file,
        `${content}\n\n// Sailor's hook drops the trailing slash itself, so an old URL ending in one\n// reaches its redirect in one hop.\nexport const trailingSlash = 'ignore';\n`
      );
      console.log(`  added trailingSlash = 'ignore' to ${rel(target.file)}`);
    }
  };
}

async function checkEnvEntry(targetDir) {
  const file = ['env.ts', 'env.js']
    .map((f) => path.join(targetDir, 'src', f))
    .find((f) => existsSync(f));
  const { content, applied } = patchEnvEntry(file ? await fs.readFile(file, 'utf8') : null);
  const ok = content !== null && applied.length === 0;
  return {
    id: 'config:env',
    label: 'sailor env vars declared in src/env.ts',
    ok,
    message: ok ? 'sailorEnvVars spread into defineEnvVars' : ENV_ENTRY_HINT,
    fixable: !ok && content !== null,
    fix: async () => {
      await ensureEnvEntry(targetDir);
    }
  };
}

async function checkViteConfig(targetDir) {
  const configPath = path.join(targetDir, 'vite.config.ts');
  if (!(await fs.pathExists(configPath))) {
    return {
      id: 'config:vite',
      label: 'vite.config.ts patches',
      ok: false,
      message: 'vite.config.ts not found',
      fixable: false
    };
  }
  const content = await fs.readFile(configPath, 'utf8');
  const { applied, manual } = patchViteConfig(content);
  if (applied.length === 0 && manual.length === 0) {
    return {
      id: 'config:vite',
      label: 'vite.config.ts patches',
      ok: true,
      message: 'all sailor patches applied',
      fixable: false
    };
  }
  const lines = [];
  if (applied.length > 0) lines.push(`    auto-fixable: ${applied.join(', ')}`);
  for (const m of manual) lines.push(`    manual: ${m.name} — ${m.hint}`);
  return {
    id: 'config:vite',
    label: 'vite.config.ts patches',
    ok: false,
    message: `vite.config.ts missing required sailor plugins\n${lines.join('\n')}`,
    fixable: applied.length > 0,
    fix: async () => {
      const fresh = await fs.readFile(configPath, 'utf8');
      const { content: patched, applied: appliedNow } = patchViteConfig(fresh);
      if (appliedNow.length > 0) {
        await fs.writeFile(configPath, patched);
        console.log(`  vite.config.ts: ${appliedNow.join(', ')}`);
      }
    }
  };
}

async function checkLegacyDbScripts(targetDir) {
  const packageJsonPath = path.join(targetDir, 'package.json');
  if (!(await fs.pathExists(packageJsonPath))) {
    return {
      id: 'scripts:legacy-db',
      label: 'Legacy db:* scripts in package.json',
      ok: true,
      message: 'no package.json',
      fixable: false
    };
  }
  const packageJson = await fs.readJson(packageJsonPath);
  const legacy = {
    'db:generate': 'npx sailor db:generate && drizzle-kit generate',
    'db:push': 'drizzle-kit push',
    'db:update': 'npm run db:generate && npm run db:push && npx sailor db:seed'
  };
  const found = Object.entries(legacy).filter(([name, val]) => packageJson.scripts?.[name] === val);
  if (found.length === 0) {
    return {
      id: 'scripts:legacy-db',
      label: 'Legacy db:* scripts in package.json',
      ok: true,
      message: 'no legacy scripts present',
      fixable: false
    };
  }
  return {
    id: 'scripts:legacy-db',
    label: 'Legacy db:* scripts in package.json',
    ok: false,
    message: `legacy script(s) shadow npx sailor: ${found.map(([n]) => n).join(', ')}`,
    fixable: true,
    fix: async () => {
      const removed = await stripLegacyDbScripts(targetDir);
      for (const name of removed) console.log(`  package.json: removed scripts.${name}`);
    }
  };
}

async function checkNestedAcorn(targetDir) {
  const duplicates = await pruneNested(targetDir, 'svelte', { dryRun: true });
  return {
    id: 'deps:nested-acorn',
    label: 'Duplicates nested under svelte',
    ok: duplicates.length === 0,
    message: duplicates.length
      ? `${duplicates.join(', ')} nested under svelte, though the top-level copy will do; bun non-registry installs nest these, and a second acorn breaks @sveltejs/acorn-typescript`
      : 'clean',
    fixable: duplicates.length > 0,
    fix: async () => {
      await dedupeNestedSvelteDeps(targetDir);
    }
  };
}

async function checkNestedSailorcmsDeps(targetDir) {
  const duplicates = await pruneNested(targetDir, 'sailorcms', { dryRun: true });
  const danger = duplicates.filter((dep) =>
    ['@sveltejs/kit', 'svelte', 'vite', '@sveltejs/vite-plugin-svelte'].includes(dep)
  );
  return {
    id: 'deps:nested-sailorcms',
    label: 'Duplicate framework deps nested under sailorcms',
    ok: duplicates.length === 0,
    message: duplicates.length
      ? `${duplicates.length} package(s) nested under sailorcms that the project's own copies should serve` +
        (danger.length > 0 ? ` (notably: ${danger.join(', ')})` : '') +
        `; bun non-registry installs copy sailor's tree here, and a second framework instance breaks things (e.g. SvelteKit redirects 500 instead of 302)`
      : 'clean',
    fixable: duplicates.length > 0,
    fix: async () => {
      await dedupeNestedSailorcmsDeps(targetDir);
    }
  };
}

async function checkDbLocked(targetDir) {
  // Read-only diagnostic — no fix.
  let dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    try {
      const envPath = path.join(targetDir, '.env');
      if (await fs.pathExists(envPath)) {
        const env = await fs.readFile(envPath, 'utf8');
        const match = env.match(/^DATABASE_URL\s*=\s*(.+)$/m);
        if (match) dbUrl = match[1].trim().replace(/^["']|["']$/g, '');
      }
    } catch {
      /* ignore */
    }
  }
  if (!dbUrl || dbUrl.startsWith('postgres') || dbUrl.startsWith('libsql://')) {
    return {
      id: 'db:locked',
      label: 'sailor.sqlite locked by another process',
      ok: true,
      message: 'not a local SQLite DB — skipping',
      fixable: false
    };
  }
  // Local sqlite: file:./sailor.sqlite or ./sailor.sqlite
  const dbPath = dbUrl.replace(/^file:/, '');
  const absPath = path.isAbsolute(dbPath) ? dbPath : path.join(targetDir, dbPath);
  if (!(await fs.pathExists(absPath))) {
    return {
      id: 'db:locked',
      label: 'sailor.sqlite locked by another process',
      ok: true,
      message: 'DB file not present yet',
      fixable: false
    };
  }
  // Try a short-timeout write probe via libsql.
  try {
    const libsqlPath = path.join(
      targetDir,
      'node_modules',
      '@libsql',
      'client',
      'lib-esm',
      'node.js'
    );
    if (!(await fs.pathExists(libsqlPath))) {
      return {
        id: 'db:locked',
        label: 'sailor.sqlite locked by another process',
        ok: true,
        message: '@libsql/client not installed yet — skipping probe',
        fixable: false
      };
    }
    const { createClient } = await import(libsqlPath);
    const client = createClient({ url: `file:${absPath}` });
    // PRAGMA user_version=user_version is a no-op write that requires the
    // write lock — same signal as a real migration without mutating state.
    await Promise.race([
      client.execute('PRAGMA user_version = user_version'),
      new Promise((_, reject) => setTimeout(() => reject(new Error('TIMEOUT')), 1500))
    ]);
    client.close();
    return {
      id: 'db:locked',
      label: 'sailor.sqlite locked by another process',
      ok: true,
      message: 'writable',
      fixable: false
    };
  } catch (err) {
    const msg = String(err?.message || err);
    if (msg.includes('SQLITE_BUSY') || msg === 'TIMEOUT' || msg.includes('database is locked')) {
      return {
        id: 'db:locked',
        label: 'sailor.sqlite locked by another process',
        ok: false,
        message:
          'DB write lock held — likely a dev server is running. Stop `bun dev` before running CLI commands that mutate schema.',
        fixable: false
      };
    }
    return {
      id: 'db:locked',
      label: 'sailor.sqlite locked by another process',
      ok: true,
      message: `probe failed (${msg}) — assuming OK`,
      fixable: false
    };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// i18n vestigial-columns check
//
// Localized entities keep their main table additive: the same columns are
// emitted whether or not `localized: true` is set, so flipping the flag is
// non-destructive. After the data migrator copies main → _locales those
// content columns on main go unused — `_locales` becomes the canonical
// store. This check lists them and offers --fix to drop them via SQLite
// `ALTER TABLE DROP COLUMN` (3.35+).
// ─────────────────────────────────────────────────────────────────────────────

const I18N_MAIN_KEEP = new Set(['id', 'created_at', 'deleted_at', 'deleted_by']);

async function loadLocalizedEntities(targetDir) {
  const { collections, globals } = await loadTemplates(targetDir);
  const out = [];
  for (const [kind, defs] of [
    ['collection', collections],
    ['global', globals]
  ]) {
    for (const [slug, def] of Object.entries(defs)) {
      if (def?.localized === true)
        out.push({ kind, slug, fields: def.fields ?? {}, template: def });
    }
  }
  return out;
}

async function openLibsqlClientForDoctor(targetDir) {
  await loadConsumerEnv(targetDir);
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) return null;
  if (dbUrl.startsWith('postgres')) return null;
  const { createClient } = await import('@libsql/client');
  const { drizzle } = await import('drizzle-orm/libsql');
  const url = dbUrl.startsWith('file:') || dbUrl.startsWith('libsql:') ? dbUrl : `file:${dbUrl}`;
  const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN, timeout: 3000 });
  return drizzle(client);
}

async function tableExistsForDoctor(db, tableName) {
  const r = await db.run(
    sql.raw(`SELECT name FROM sqlite_master WHERE type='table' AND name='${tableName}'`)
  );
  return (r.rows || []).length > 0;
}

async function columnsForDoctor(db, tableName) {
  const r = await db.run(sql.raw(`PRAGMA table_info("${tableName}")`));
  return (r.rows || []).map((row) => row.name);
}

async function checkI18nVestigialColumns(targetDir) {
  const entities = await loadLocalizedEntities(targetDir);
  if (entities.length === 0) {
    return {
      id: 'i18n:vestigial-main-columns',
      label: 'Localized main tables: vestigial content columns',
      ok: true,
      message: 'no localized entities — skipping',
      fixable: false
    };
  }

  const db = await openLibsqlClientForDoctor(targetDir);
  if (!db) {
    return {
      id: 'i18n:vestigial-main-columns',
      label: 'Localized main tables: vestigial content columns',
      ok: true,
      message: 'DATABASE_URL unset or Postgres — skipping (sqlite/libsql only)',
      fixable: false
    };
  }

  const findings = []; // { kind, slug, mainTable, vestigial: [colName] }

  for (const e of entities) {
    const mainTable = `${e.kind === 'collection' ? 'collection_' : 'global_'}${e.slug}`;
    const localesTable = `${mainTable}_locales`;
    if (!(await tableExistsForDoctor(db, mainTable))) continue;
    if (!(await tableExistsForDoctor(db, localesTable))) continue;

    const mainCols = await columnsForDoctor(db, mainTable);
    const localesCols = new Set(await columnsForDoctor(db, localesTable));
    const fkField = `${e.slug}_id`;

    const vestigial = mainCols.filter(
      (c) => localesCols.has(c) && !I18N_MAIN_KEEP.has(c) && c !== fkField && c !== 'locale'
    );
    if (vestigial.length > 0) findings.push({ ...e, mainTable, vestigial });
  }

  if (findings.length === 0) {
    return {
      id: 'i18n:vestigial-main-columns',
      label: 'Localized main tables: vestigial content columns',
      ok: true,
      message: 'no vestigial content columns on localized main tables',
      fixable: false
    };
  }

  const detail = findings.map(
    (f) => `    ${f.mainTable} — ${f.vestigial.length} column(s): ${f.vestigial.join(', ')}`
  );

  return {
    id: 'i18n:vestigial-main-columns',
    label: 'Localized main tables: vestigial content columns',
    ok: false,
    // Informational only — fixable: false. db:update's two-phase flow now
    // drops vestigial columns as part of regular drizzle migrations (recorded
    // in __drizzle_migrations), so this check should only find anything on
    // databases that pre-date the two-phase landing OR were partially
    // migrated. The remedy is `npx sailor db:update` (re-runs phase 2),
    // not an out-of-band DROP — that's what caused the schema-drift loop
    // we're moving away from. Detail kept for debugging visibility.
    message:
      `${findings.length} localized main table(s) carry content columns shadowed by _locales\n${detail.join('\n')}\n` +
      `    Remedy: re-run \`npx sailor db:update\` — phase 2 will drop these via a normal drizzle migration.`,
    fixable: false
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// i18n orphan-locale check
//
// Removing a locale from `content.i18n.locales` is intentionally non-destructive
// (data preservation). This check surfaces drift between configured locales
// and `_locales` rows actually in the DB — the remedy is the destructive
// `npx sailor content:purge-locale <code>` CLI, not an auto-fix.
// ─────────────────────────────────────────────────────────────────────────────

async function loadConfiguredLocales(targetDir) {
  const settingsPath = path.join(targetDir, 'src', 'lib', 'sailor', 'templates', 'settings.ts');
  if (!existsSync(settingsPath)) return null;
  try {
    const mod = await import(pathToFileURL(settingsPath).href);
    const settings = mod.settings ?? mod.default ?? {};
    const locales = settings?.content?.i18n?.locales;
    return Array.isArray(locales) ? locales : null;
  } catch {
    return null;
  }
}

async function distinctLocalesInTable(db, tableName) {
  try {
    const r = await db.run(sql.raw(`SELECT DISTINCT locale FROM "${tableName}"`));
    return (r.rows || []).map((row) => row.locale).filter((v) => typeof v === 'string' && v);
  } catch {
    return [];
  }
}

async function checkI18nOrphanLocales(targetDir) {
  const entities = await loadLocalizedEntities(targetDir);
  if (entities.length === 0) {
    return {
      id: 'i18n:orphan-locales',
      label: 'Localized _locales rows with codes outside content.i18n.locales',
      ok: true,
      message: 'no localized entities — skipping',
      fixable: false
    };
  }

  const configured = await loadConfiguredLocales(targetDir);
  if (!configured) {
    return {
      id: 'i18n:orphan-locales',
      label: 'Localized _locales rows with codes outside content.i18n.locales',
      ok: true,
      message: 'content.i18n.locales not readable from settings.ts — skipping',
      fixable: false
    };
  }

  const db = await openLibsqlClientForDoctor(targetDir);
  if (!db) {
    return {
      id: 'i18n:orphan-locales',
      label: 'Localized _locales rows with codes outside content.i18n.locales',
      ok: true,
      message: 'DATABASE_URL unset or Postgres — skipping (sqlite/libsql only)',
      fixable: false
    };
  }

  const configuredSet = new Set(configured);
  const orphansByLocale = new Map(); // locale → Array<{ kind, slug, table }>

  for (const e of entities) {
    const mainTable = `${e.kind === 'collection' ? 'collection_' : 'global_'}${e.slug}`;
    const localesTable = `${mainTable}_locales`;
    if (!(await tableExistsForDoctor(db, localesTable))) continue;

    const present = await distinctLocalesInTable(db, localesTable);
    for (const code of present) {
      if (configuredSet.has(code)) continue;
      const bucket = orphansByLocale.get(code) ?? [];
      bucket.push({ ...e, table: localesTable });
      orphansByLocale.set(code, bucket);
    }
  }

  if (orphansByLocale.size === 0) {
    return {
      id: 'i18n:orphan-locales',
      label: 'Localized _locales rows with codes outside content.i18n.locales',
      ok: true,
      message: 'no orphan locale rows',
      fixable: false
    };
  }

  const detail = [];
  for (const [code, entries] of orphansByLocale) {
    const labels = entries.map((e) => `${e.kind}:${e.slug}`).join(', ');
    detail.push(`    '${code}' — in: ${labels}`);
  }

  return {
    id: 'i18n:orphan-locales',
    label: 'Localized _locales rows with codes outside content.i18n.locales',
    ok: false,
    message:
      `${orphansByLocale.size} locale code(s) present in DB but missing from content.i18n.locales\n${detail.join('\n')}\n` +
      `    Remedy: \`npx sailor content:purge-locale <code>\` per orphan locale (destructive — review first).`,
    fixable: false
  };
}

// Flat (singleton) globals are keyed by convention: the single row's `id` must
// equal the global's `slug`. `getGlobals('<slug>')` looks the row up by that id,
// so a seeded/imported row with a different id silently resolves to null. This
// surfaces those mismatches (the fix — rewriting a PK + repointing child FKs —
// is left manual).
async function loadFlatGlobals(targetDir) {
  const { globals } = await loadTemplates(targetDir);
  return Object.entries(globals)
    .filter(([, def]) => def?.dataType === 'flat')
    .map(([slug]) => ({ slug }));
}

// ─────────────────────────────────────────────────────────────────────────────
// Localized global many-to-many anchor
//
// Each translation owns its relation picks: junction rows for a localized
// entity point at the `_locales` row. Before 2.0.1 the admin wrote localized
// globals' many-to-many edges against the main row instead, which the public
// readers never see. The fix copies each main-anchored edge set onto every
// translation of that item (replacing what those translations had, since the
// main-anchored set is what editors last saved) and drops the originals.
// ─────────────────────────────────────────────────────────────────────────────

function junctionTablesForFields(slug, fields) {
  const out = [];
  for (const [name, def] of Object.entries(fields || {})) {
    if (def?.type !== 'relation' || def?.relation?.type !== 'many-to-many') continue;
    const snake = name.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
    out.push(def.relation.through || `junction_${slug}_${snake}`);
  }
  return out;
}

async function checkLocalizedGlobalJunctionAnchor(targetDir) {
  const id = 'i18n:global-junction-anchor';
  const label = 'Localized globals: many-to-many edges on the main row';
  const globals = (await loadLocalizedEntities(targetDir)).filter((e) => e.kind === 'global');
  if (globals.length === 0) {
    return { id, label, ok: true, message: 'no localized globals — skipping', fixable: false };
  }
  const db = await openLibsqlClientForDoctor(targetDir);
  if (!db) {
    return {
      id,
      label,
      ok: true,
      message: 'DATABASE_URL unset or Postgres — skipping (sqlite/libsql only)',
      fixable: false
    };
  }

  const offenders = [];
  for (const g of globals) {
    const mainTable = `global_${g.slug}`;
    const localesTable = `${mainTable}_locales`;
    if (!(await tableExistsForDoctor(db, mainTable))) continue;
    if (!(await tableExistsForDoctor(db, localesTable))) continue;
    for (const junction of junctionTablesForFields(g.slug, g.fields)) {
      if (!(await tableExistsForDoctor(db, junction))) continue;
      const r = await db.run(
        sql.raw(
          `SELECT COUNT(*) AS n FROM "${junction}" WHERE global_id IN (SELECT id FROM "${mainTable}")`
        )
      );
      const n = Number(r.rows?.[0]?.n) || 0;
      if (n > 0) offenders.push({ slug: g.slug, mainTable, localesTable, junction, count: n });
    }
  }

  if (offenders.length === 0) {
    return {
      id,
      label,
      ok: true,
      message: 'all localized global edges are per translation',
      fixable: false
    };
  }

  const detail = offenders.map((o) => `    ${o.junction} — ${o.count} row(s)`).join('\n');
  return {
    id,
    label,
    ok: false,
    message:
      `${offenders.length} junction table(s) hold edges on the main row of a localized global, so the site and editor don't see them\n${detail}\n` +
      `    --fix copies them onto every translation of the item. Back up first (\`npx sailor db:backup\`).`,
    fixable: true,
    fix: async () => {
      for (const o of offenders) {
        const cols = (await columnsForDoctor(db, o.junction)).filter(
          (col) => col !== 'id' && col !== 'global_id'
        );
        const colList = cols.map((col) => `"${col}"`).join(', ');
        const mains = await db.run(
          sql.raw(
            `SELECT DISTINCT global_id FROM "${o.junction}" WHERE global_id IN (SELECT id FROM "${o.mainTable}")`
          )
        );
        for (const { global_id: mainId } of mains.rows || []) {
          const locales = await db.run(
            sql`SELECT id FROM ${sql.identifier(o.localesTable)} WHERE ${sql.identifier(`${o.slug}_id`)} = ${mainId}`
          );
          const localeIds = (locales.rows || []).map((row) => row.id);
          if (localeIds.length === 0) continue;
          const edges = await db.run(
            sql`SELECT * FROM ${sql.identifier(o.junction)} WHERE global_id = ${mainId}`
          );
          const statements = [];
          for (const localeId of localeIds) {
            statements.push(
              sql`DELETE FROM ${sql.identifier(o.junction)} WHERE global_id = ${localeId}`
            );
            for (const edge of edges.rows || []) {
              statements.push(
                sql`INSERT INTO ${sql.identifier(o.junction)} (id, global_id, ${sql.raw(colList)}) VALUES (${crypto.randomUUID()}, ${localeId}, ${sql.join(
                  cols.map((col) => sql`${edge[col]}`),
                  sql`, `
                )})`
              );
            }
          }
          statements.push(
            sql`DELETE FROM ${sql.identifier(o.junction)} WHERE global_id = ${mainId}`
          );
          await db.batch(statements.map((st) => db.run(st)));
        }
      }
    }
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Localized content still on the main row
//
// A localized item's arrays, files, junctions, blocks, tags and revisions
// belong to its translation. Rows left on the main row (a flip before the
// migrator knew about core fields like `og_image`, or tags and revisions,
// which it didn't move) are invisible to the admin and the site. The fix
// moves them to the default-language translation. Localized globals'
// junctions are left to the anchor check, which copies them to every
// translation.
// ─────────────────────────────────────────────────────────────────────────────

async function loadDefaultLocale(targetDir) {
  const settingsPath = path.join(targetDir, 'src', 'lib', 'sailor', 'templates', 'settings.ts');
  if (!existsSync(settingsPath)) return null;
  try {
    const mod = await import(pathToFileURL(settingsPath).href);
    return (mod.settings ?? mod.default ?? {})?.content?.i18n?.default ?? null;
  } catch {
    return null;
  }
}

async function checkLocalizedContentOnMain(targetDir) {
  const id = 'i18n:content-on-main';
  const label = 'Localized content still attached to the main row';
  const entities = await loadLocalizedEntities(targetDir);
  if (entities.length === 0) {
    return { id, label, ok: true, message: 'no localized entities — skipping', fixable: false };
  }
  const defaultLocale = await loadDefaultLocale(targetDir);
  const db = await openLibsqlClientForDoctor(targetDir);
  if (!db || !defaultLocale) {
    return {
      id,
      label,
      ok: true,
      message: 'DATABASE_URL unset, Postgres, or no content.i18n.default — skipping',
      fixable: false
    };
  }

  const offenders = [];
  for (const e of entities) {
    const options = { skipJunctions: e.kind === 'global' };
    const found = await countOnMain(db, e.kind, e.slug, e.template, defaultLocale, options);
    if (found.length > 0) offenders.push({ ...e, options, found });
  }

  if (offenders.length === 0) {
    return {
      id,
      label,
      ok: true,
      message: 'all localized content is on its translation',
      fixable: false
    };
  }

  const detail = offenders
    .flatMap((o) => o.found.map((f) => `    ${o.kind}:${o.slug} — ${f.table}: ${f.count} row(s)`))
    .join('\n');
  return {
    id,
    label,
    ok: false,
    message:
      `rows that belong to a translation still point at the main row, so the admin and site don't see them\n${detail}\n` +
      `    --fix moves them to the '${defaultLocale}' translation. Back up first (\`npx sailor db:backup\`).`,
    fixable: true,
    fix: async () => {
      for (const o of offenders) {
        await moveToTranslation(db, o.kind, o.slug, o.template, defaultLocale, o.options);
      }
    }
  };
}

async function checkFlatGlobalIdMismatch(targetDir) {
  const id = 'globals:flat-id-mismatch';
  const label = 'Flat (singleton) global rows whose id ≠ slug';
  const flats = await loadFlatGlobals(targetDir);
  if (flats.length === 0) {
    return { id, label, ok: true, message: 'no flat globals — skipping', fixable: false };
  }
  const db = await openLibsqlClientForDoctor(targetDir);
  if (!db) {
    return {
      id,
      label,
      ok: true,
      message: 'DATABASE_URL unset or Postgres — skipping (sqlite/libsql only)',
      fixable: false
    };
  }

  const offenders = [];
  for (const g of flats) {
    const table = `global_${g.slug}`;
    if (!(await tableExistsForDoctor(db, table))) continue;
    const r = await db.run(sql.raw(`SELECT id FROM "${table}" WHERE id <> '${g.slug}'`));
    for (const row of r.rows || []) offenders.push({ slug: g.slug, rowId: row.id });
  }

  if (offenders.length === 0) {
    return { id, label, ok: true, message: 'all flat global rows keyed by slug', fixable: false };
  }

  const detail = offenders
    .map((o) => `    global '${o.slug}' — row id '${o.rowId}' (expected '${o.slug}')`)
    .join('\n');
  return {
    id,
    label,
    ok: false,
    message:
      `${offenders.length} flat global row(s) whose id ≠ slug — \`getGlobals('<slug>')\` resolves to null for these\n${detail}\n` +
      `    A flat global is a singleton: its row id must equal its slug. Re-seed/import with id = slug (or update the row id + any child-table FKs).`,
    fixable: false
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Legacy content `status` values
//
// The stored vocabulary is 'published' | 'draft' ('all' is a query-side filter,
// never written to a row). 0.2.0-era installs wrote 'active', which matches
// neither: every content read applies `eq(status, 'published')` by default, so
// those rows resolve to null/[] with no error anywhere — a `{#if}` renders
// nothing and the page still returns 200. Flat globals ignore status entirely,
// so a broken install can look half-working. NULL fails the same way.
//
// No sailor command migrates these (db:repair covers schema, db:repair-timestamps
// covers epoch drift), so the remedy is a reviewed UPDATE per table.
// ─────────────────────────────────────────────────────────────────────────────

const VALID_CONTENT_STATUS = new Set(['published', 'draft']);

// Content tables are `collection_<slug>` / `global_<slug>` (plus their `_locales`
// side tables). The prefix filter is what keeps `users.status` ('active' is
// legitimate there), `search_index.status`, and `mail_events.status` out of
// scope — those carry unrelated vocabularies.
async function contentTablesWithStatus(db) {
  const r = await db.run(
    sql.raw(
      `SELECT name FROM sqlite_master WHERE type='table' ` +
        `AND (name LIKE 'collection\\_%' ESCAPE '\\' OR name LIKE 'global\\_%' ESCAPE '\\') ` +
        `ORDER BY name`
    )
  );
  const out = [];
  for (const row of r.rows || []) {
    const cols = await columnsForDoctor(db, row.name);
    if (cols.includes('status')) out.push(row.name);
  }
  return out;
}

/**
 * Junction rows whose owning or target row is gone.
 *
 * Until 0.9.4 a permanent delete removed the entity but not its junction
 * edges, so purged items leave edges behind that still read as real: counts,
 * relation filters and reverse panels all report items that no longer exist.
 * A category can look non-empty while being entirely empty.
 *
 * Read-only. The remedy is a plain DELETE, but it is emitted for review rather
 * than run, since this writes to a consumer's content database.
 */
async function checkOrphanedChildren(targetDir) {
  const id = 'content:orphaned-children';
  const label = 'Child rows of deleted content';
  const db = await openLibsqlClientForDoctor(targetDir);
  if (!db) {
    return {
      id,
      label,
      ok: true,
      message: 'DATABASE_URL unset or Postgres — skipping (sqlite/libsql only)',
      fixable: false
    };
  }

  const templates = await loadTemplates(targetDir);
  const found = await findOrphanedChildren(db, templates);
  if (found.length === 0) {
    return { id, label, ok: true, message: 'no child rows of deleted content', fixable: false };
  }

  const detail = found.flatMap((entry) =>
    entry.tables.map((t) => `    ${entry.kind}:${entry.slug} — ${t.table}: ${t.count} row(s)`)
  );
  return {
    id,
    label,
    ok: false,
    message:
      `rows that belong to content that no longer exists — relations among them still read ` +
      `as real, so counts and filters over-report\n${detail.join('\n')}\n` +
      `    --fix deletes them, with anything below them. Back up first (\`npx sailor db:backup\`).`,
    fixable: true,
    fix: async () => {
      await deleteOrphanedChildren(db, found, templates.blocks);
    }
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Stale per-use crops
//
// A file field's `crop.aspectRatio` changed after editors cropped. The site
// ignores those crops and the field marks them "Crop again"; this lists them.
// ─────────────────────────────────────────────────────────────────────────────

async function checkStaleCrops(targetDir) {
  const id = 'files:stale-crops';
  const label = 'Image crops that no longer fit their field';
  const db = await openLibsqlClientForDoctor(targetDir);
  if (!db) {
    return {
      id,
      label,
      ok: true,
      message: 'DATABASE_URL unset or Postgres — skipping (sqlite/libsql only)',
      fixable: false
    };
  }

  const found = await findStaleCrops(db, await loadTemplates(targetDir));
  if (found.length === 0) {
    return { id, label, ok: true, message: 'every crop fits its field', fixable: false };
  }

  const detail = found.map(
    (f) => `    ${f.kind}:${f.slug} — ${f.path}: ${f.count} crop(s), field is now ${f.ratio}`
  );
  return {
    id,
    label,
    ok: false,
    message:
      `the field's aspect ratio changed after these were cropped, so they show the whole ` +
      `image; the field marks each one "Crop again"\n${detail.join('\n')}\n` +
      `    Re-crop them in the editor, or --fix clears them (the site already ignores them).`,
    fixable: true,
    fix: async () => {
      await clearStaleCrops(db, found);
    }
  };
}

/**
 * The statuses a template declares for itself (`status` with `options`), by
 * main table, with its default. Tables not listed take published|draft.
 */
async function declaredStatuses(targetDir) {
  const { collections = {}, globals = {} } = await loadTemplates(targetDir);
  const out = new Map();
  for (const [kind, defs] of [
    ['collection', collections],
    ['global', globals]
  ]) {
    for (const [slug, def] of Object.entries(defs)) {
      const field = def?.fields?.status;
      if (!Array.isArray(field?.options) || field.options.length === 0) continue;
      const values = field.options.map((o) => (typeof o === 'object' ? o?.value : o));
      out.set(`${kind}_${slug}`, {
        values: new Set(values.filter((v) => typeof v === 'string')),
        fallback: typeof field.default === 'string' ? field.default : values[0]
      });
    }
  }
  return out;
}

async function checkLegacyContentStatus(targetDir) {
  const id = 'content:legacy-status';
  const label = 'Content rows with a status their template does not allow';
  const db = await openLibsqlClientForDoctor(targetDir);
  if (!db) {
    return {
      id,
      label,
      ok: true,
      message: 'DATABASE_URL unset or Postgres — skipping (sqlite/libsql only)',
      fixable: false
    };
  }

  const tables = await contentTablesWithStatus(db);
  if (tables.length === 0) {
    return {
      id,
      label,
      ok: true,
      message: 'no content tables with a status column — skipping',
      fixable: false
    };
  }

  const declared = await declaredStatuses(targetDir);
  const offenders = [];
  for (const table of tables) {
    const allowed = declared.get(table)?.values ?? VALID_CONTENT_STATUS;
    const r = await db.run(sql.raw(`SELECT status, COUNT(*) AS n FROM "${table}" GROUP BY status`));
    for (const row of r.rows || []) {
      if (typeof row.status === 'string' && allowed.has(row.status)) continue;
      offenders.push({
        table,
        value: row.status,
        count: Number(row.n) || 0,
        target: declared.get(table)?.fallback ?? 'published'
      });
    }
  }

  // Lists filter on 'published' by default, so own statuses without it read as hidden there
  const noPublished = [...declared]
    .filter(([table, d]) => tables.includes(table) && !d.values.has('published'))
    .map(([table]) => table);
  const note = noPublished.length
    ? `; ${noPublished.join(', ')} declare their own statuses without 'published', so default queries (e.g. getGlobals) need an explicit status filter to list them`
    : '';

  if (offenders.length === 0) {
    return {
      id,
      label,
      ok: true,
      message: `all content status values allowed (${tables.length} table(s) scanned)${note}`,
      fixable: false
    };
  }

  const rows = offenders.reduce((n, o) => n + o.count, 0);
  const detail = offenders.map(
    (o) => `    ${o.table} — ${o.value === null ? 'NULL' : `'${o.value}'`} × ${o.count} row(s)`
  );
  const updates = offenders.map(
    (o) =>
      `      UPDATE "${o.table}" SET status = '${o.target}' WHERE status ` +
      `${o.value === null ? 'IS NULL' : `= '${o.value}'`};`
  );

  return {
    // Informational only. The right target ('published' vs 'draft') depends on
    // what the legacy value meant in that install, so this stays a reviewed
    // UPDATE rather than a --fix that writes to a consumer's content DB.
    id,
    label,
    ok: false,
    message:
      `${rows} content row(s) carry a status their template doesn't allow (published|draft unless it declares its own) — these read as invisible ` +
      `(every query filters status = 'published' by default)${note}\n${detail.join('\n')}\n` +
      `    Remedy — back up first (\`npx sailor db:backup\`), then review and run:\n${updates.join('\n')}\n` +
      `    Map each value deliberately: the template's default (else 'published') is assumed above, but a legacy 'inactive'/'hidden' likely means 'draft'.`,
    fixable: false
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// better-auth account issuer
//
// better-auth <=1.6 identified a linked account by (provider_id, account_id).
// 1.7 scopes identity by a new `issuer` field and looks accounts up with
// (issuer, account_id), so a row written before 1.7 is invisible to it — OAuth
// sign-in fails and the account reads as unlinked. Sailor generates the
// `accounts` table itself, so neither `db:update` nor better-auth's own
// migrator backfills it; `npx sailor db:repair-accounts` does.
// ─────────────────────────────────────────────────────────────────────────────

async function checkAccountIssuer(targetDir) {
  const id = 'auth:account-issuer';
  const label = 'better-auth accounts.issuer populated';
  const db = await openLibsqlClientForDoctor(targetDir);
  if (!db) {
    return {
      id,
      label,
      ok: true,
      message: 'DATABASE_URL unset or Postgres — skipping (sqlite/libsql only)',
      fixable: false
    };
  }
  if (!(await tableExistsForDoctor(db, 'accounts'))) {
    return { id, label, ok: true, message: 'no accounts table — skipping', fixable: false };
  }

  const cols = await columnsForDoctor(db, 'accounts');
  if (!cols.includes('issuer')) {
    return {
      id,
      label,
      ok: false,
      message:
        "accounts.issuer column is missing — better-auth >=1.7 can't resolve any linked account\n" +
        '    Remedy: `npx sailor db:update` to add the column, then `npx sailor db:repair-accounts` to backfill it.',
      fixable: false
    };
  }

  const r = await db.run(
    sql.raw(
      `SELECT provider_id, COUNT(*) AS n FROM accounts ` +
        `WHERE issuer IS NULL OR issuer = '' GROUP BY provider_id`
    )
  );
  const rows = r.rows || [];
  if (rows.length === 0) {
    return { id, label, ok: true, message: 'every account row has an issuer', fixable: false };
  }

  const total = rows.reduce((n, row) => n + (Number(row.n) || 0), 0);
  const detail = rows.map((row) => `    ${row.provider_id} — ${Number(row.n) || 0} row(s)`);
  return {
    id,
    label,
    ok: false,
    message:
      `${total} account row(s) have no issuer — invisible to better-auth >=1.7 (OAuth sign-in fails, ` +
      `accounts read as unlinked)\n${detail.join('\n')}\n` +
      '    Remedy: `npx sailor db:repair-accounts` (add `--dry-run` to preview).',
    fixable: true,
    fix: () => runAccountsRepair(targetDir, runAccountIssuerRepair)
  };
}

async function runAccountsRepair(targetDir, repair) {
  const { client } = await createConsumerLibsqlClient(targetDir);
  try {
    const { status } = await repair({ client });
    if (status === 'refused') throw new Error('repair refused, see above');
  } finally {
    client.close?.();
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// better-auth credential account_id
//
// Every better-auth path that creates a credential account writes
// `accountId: user.id`, and 1.7's email sign-in resolves the row with
// (provider_id, issuer, account_id === user.id). A row holding anything else
// is invisible to that lookup, so the user can never sign in — and the error
// is the same INVALID_EMAIL_OR_PASSWORD a wrong password gives, so it reads as
// a forgotten password rather than a broken row.
// ─────────────────────────────────────────────────────────────────────────────

async function checkCredentialAccountId(targetDir) {
  const id = 'auth:credential-account-id';
  const label = 'credential accounts.account_id matches the user id';
  const db = await openLibsqlClientForDoctor(targetDir);
  if (!db) {
    return {
      id,
      label,
      ok: true,
      message: 'DATABASE_URL unset or Postgres — skipping (sqlite/libsql only)',
      fixable: false
    };
  }
  if (!(await tableExistsForDoctor(db, 'accounts'))) {
    return { id, label, ok: true, message: 'no accounts table — skipping', fixable: false };
  }

  const r = await db.run(
    sql.raw(
      `SELECT a.user_id AS user_id, a.account_id AS account_id, u.email AS email ` +
        `FROM accounts a LEFT JOIN users u ON u.id = a.user_id ` +
        `WHERE a.provider_id = 'credential' AND a.account_id <> a.user_id`
    )
  );
  const rows = r.rows || [];
  if (rows.length === 0) {
    return {
      id,
      label,
      ok: true,
      message: 'every credential account_id matches its user id',
      fixable: false
    };
  }

  const detail = rows.map(
    (row) => `    ${row.email ?? row.user_id} — account_id '${row.account_id}'`
  );
  return {
    id,
    label,
    ok: false,
    message:
      `${rows.length} credential account(s) have a mismatched account_id — better-auth >=1.7 ` +
      `can't resolve them, so those users can never sign in\n${detail.join('\n')}\n` +
      '    Remedy: `npx sailor db:repair-accounts` (add `--dry-run` to preview).',
    fixable: true,
    fix: () => runAccountsRepair(targetDir, runCredentialAccountIdRepair)
  };
}

/**
 * Checks that only make sense where sailor is a *dependency*. Run inside the
 * sailorcms repo itself they report problems that cannot exist: the library is
 * not installed into itself, so there is no `vite.config.ts` patch to apply and
 * no nested copy to dedupe. Reporting them there trains you to ignore doctor's
 * output, which is worse than not running the check.
 */
const CONSUMER_ONLY_CHECKS = new Set([
  checkScaffoldRouteClash,
  checkSvelteConfig,
  checkTsconfig,
  checkKit2Leftovers,
  checkViteConfig,
  checkEnvEntry,
  checkAppLocals,
  checkTrailingSlash,
  checkLegacyDbScripts,
  checkNestedSailorcmsDeps
]);

// Checks whose fixes write only to the database, never to project files or
// node_modules. These may run in the sailorcms repo, whose sailor.sqlite is a
// dev database like any other.
const DATABASE_CHECKS = new Set([
  checkI18nVestigialColumns,
  checkI18nOrphanLocales,
  checkLocalizedGlobalJunctionAnchor,
  checkLocalizedContentOnMain,
  checkFlatGlobalIdMismatch,
  checkLegacyContentStatus,
  checkOrphanedChildren,
  checkStaleCrops,
  checkAccountIssuer,
  checkCredentialAccountId
]);

const CHECKS = [
  checkStaleMigratedImports,
  checkScaffoldRouteClash,
  checkSvelteConfig,
  checkTsconfig,
  checkKit2Leftovers,
  checkViteConfig,
  checkEnvEntry,
  checkAppLocals,
  checkTrailingSlash,
  checkLegacyDbScripts,
  checkNestedAcorn,
  checkNestedSailorcmsDeps,
  checkDbLocked,
  checkI18nVestigialColumns,
  checkI18nOrphanLocales,
  checkLocalizedGlobalJunctionAnchor,
  checkLocalizedContentOnMain,
  checkFlatGlobalIdMismatch,
  checkLegacyContentStatus,
  checkOrphanedChildren,
  checkStaleCrops,
  checkAccountIssuer,
  checkCredentialAccountId
];

// Tiny ANSI color helpers. Respects NO_COLOR (https://no-color.org/) and
// non-TTY output (pipes, CI logs without TTY) — falls through to plain text.
const useColor = process.stdout.isTTY && !process.env.NO_COLOR && process.env.TERM !== 'dumb';
const c = {
  green: (s) => (useColor ? `\x1b[32m${s}\x1b[0m` : s),
  red: (s) => (useColor ? `\x1b[31m${s}\x1b[0m` : s),
  yellow: (s) => (useColor ? `\x1b[33m${s}\x1b[0m` : s),
  cyan: (s) => (useColor ? `\x1b[36m${s}\x1b[0m` : s),
  dim: (s) => (useColor ? `\x1b[2m${s}\x1b[0m` : s),
  bold: (s) => (useColor ? `\x1b[1m${s}\x1b[0m` : s)
};

export function registerDoctor(program) {
  program
    .command('doctor')
    .description('Diagnose common Sailor CMS consumer-side setup issues')
    .option('--fix', 'Auto-apply fixes for fixable issues')
    .action(async (options) => {
      const targetDir = process.cwd();
      console.log(
        `\n${c.bold(c.cyan('Sailor doctor'))} ${c.dim('—')} ${path.basename(targetDir)}\n`
      );

      // Read the package name rather than the folder name — a consumer may well
      // have cloned into a directory called `sailorcms`.
      let isSailorItself = false;
      try {
        const pkg = await fs.readJson(path.join(targetDir, 'package.json'));
        isSailorItself = pkg?.name === 'sailorcms';
      } catch {
        // No package.json, or unreadable — treat it as a consumer and run everything.
      }
      if (isSailorItself) {
        console.log(
          `${c.dim('  sailorcms repo — skipping checks that only apply where sailor is installed')}\n`
        );
      }

      const results = [];
      for (const check of CHECKS) {
        if (isSailorItself && CONSUMER_ONLY_CHECKS.has(check)) continue;
        try {
          results.push({ ...(await check(targetDir)), databaseOnly: DATABASE_CHECKS.has(check) });
        } catch (err) {
          results.push({
            id: check.name,
            label: check.name,
            ok: false,
            message: `check threw: ${err?.message || err}`,
            fixable: false
          });
        }
      }

      for (const r of results) {
        const mark = r.ok ? c.green('✓') : c.red('✗');
        const tag = r.fixable && !r.ok ? c.yellow(' (fixable)') : '';
        const label = r.ok ? r.label : c.bold(r.label);
        console.log(`${mark} ${label}${tag}`);
        console.log(`  ${c.dim(r.message)}`);
        console.log('');
      }

      const failing = results.filter((r) => !r.ok);
      let fixable = failing.filter((r) => r.fixable);

      if (failing.length === 0) {
        console.log(c.green(c.bold('All checks passed.')));
        return;
      }

      if (!options.fix) {
        console.log(
          `${c.bold(`${failing.length} issue(s) found`)}, ${c.yellow(`${fixable.length} fixable`)}. Re-run with ${c.cyan('--fix')} to apply.`
        );
        process.exit(failing.length === fixable.length ? 0 : 1);
      }

      if (fixable.length === 0) {
        console.log(c.red(`${failing.length} issue(s) found, none auto-fixable.`));
        process.exit(1);
      }

      // Inside the sailorcms package itself, only database fixes run: fixes
      // like `dedupeNestedSailorcmsDeps` delete `node_modules/sailorcms/node_modules`,
      // which in the upstream repo IS the dev workspace's framework installs —
      // running them here breaks the working tree.
      if (await isCorePackage(targetDir)) {
        const skipped = fixable.filter((r) => !r.databaseOnly);
        if (skipped.length > 0) {
          console.log(
            c.yellow(
              `Detected sailorcms package source — skipping ${skipped.length} fix(es) that touch project files or node_modules.`
            )
          );
          console.log(c.dim('  Resolve those via git instead.\n'));
          fixable = fixable.filter((r) => r.databaseOnly);
        }
        if (fixable.length === 0) process.exit(1);
      }

      console.log(`${c.bold(`Applying ${fixable.length} fix(es):`)}\n`);
      for (const r of fixable) {
        console.log(c.cyan(`→ ${r.label}`));
        try {
          await r.fix();
        } catch (err) {
          console.error(`  ${c.red('✗ fix failed:')} ${err?.message || err}`);
        }
        console.log('');
      }
      const unfixed = failing.length - fixable.length;
      console.log(
        unfixed === 0
          ? c.green(c.bold('✅ All fixable issues resolved.'))
          : `${c.green(`✅ Applied ${fixable.length} fix(es)`)}; ${c.yellow(`${unfixed} issue(s) need manual attention.`)}`
      );
      if (unfixed > 0) process.exit(1);
    });
}
