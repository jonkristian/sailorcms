// The project's templates and Sailor's TypeScript sources, loaded for CLI
// tools that run under plain Node.

import path from 'path';
import { existsSync } from 'fs';
import { pathToFileURL } from 'url';

/**
 * An importer for TypeScript files. Templates and the content modules use
 * extensionless imports, so under plain Node they load through tsx (which
 * drizzle-kit brings along); under tsx or bun a plain import works.
 */
export async function typescriptImporter() {
  if (process.versions.bun || process.env.TSX) {
    return (file) => import(pathToFileURL(file).href);
  }
  const { tsImport } = await import('tsx/esm/api');
  return (file) => tsImport(pathToFileURL(file).href, import.meta.url);
}

const GROUPS = {
  collections: 'collectionDefinitions',
  globals: 'globalDefinitions',
  blocks: 'blockDefinitions'
};

/**
 * The project's template definitions, keyed by definition key (the slug table
 * names use), read from each `templates/<group>/index.ts`.
 * Returns `{ collections, globals, blocks }`.
 */
export async function loadTemplates(targetDir) {
  const load = await typescriptImporter();
  const base = path.join(targetDir, 'src', 'lib', 'sailor', 'templates');
  const out = {};
  for (const [group, exportName] of Object.entries(GROUPS)) {
    const index = path.join(base, group, 'index.ts');
    out[group] = existsSync(index) ? ((await load(index))[exportName] ?? {}) : {};
  }
  return out;
}
