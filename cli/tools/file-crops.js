// Per-use crops that no longer fit their file field: the template's
// `crop.aspectRatio` changed after editors cropped. The site already ignores
// them (the use shows the whole image) and the field marks them "Crop
// again"; doctor lists them so a ratio change is visible in one place.

import path from 'path';
import { sql } from 'drizzle-orm';
import { typescriptImporter } from './templates.js';

let modules = null;

/** storage, effectiveFields and the file-use model, from the package source (TypeScript). */
async function contentModules() {
  if (!modules) {
    const pkgRoot = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..');
    const core = path.join(pkgRoot, 'src', 'lib', 'sailor', 'core');
    const load = await typescriptImporter();
    modules = {
      storage: await load(path.join(core, 'content', 'storage.ts')),
      effectiveFields: (await load(path.join(core, 'content', 'effective-fields.ts')))
        .effectiveFields,
      fileUse: await load(path.join(core, 'files', 'file-use.ts'))
    };
  }
  return modules;
}

/** Every file field with a locked crop, as `{ table, path, aspectRatio }`, arrays included. */
function lockedFileFields(storage, fileUse, table, fields, prefix = '') {
  const out = [];
  for (const [name, field] of Object.entries(fields ?? {})) {
    const kind = storage.storageKind(field);
    const child = storage.childTable(table, name);
    if (kind === 'file') {
      const option = fileUse.cropOption(field);
      if (option?.aspectRatio) {
        out.push({ table: child, path: `${prefix}${name}`, option });
      }
    } else if (kind === 'array') {
      out.push(
        ...lockedFileFields(storage, fileUse, child, field.items?.properties, `${prefix}${name}[].`)
      );
    }
  }
  return out;
}

/** A ratio as people write it: 16:9, 3:2, or 1.85:1 when it has no small form. */
function ratioLabel(ratio) {
  for (let h = 1; h <= 32; h++) {
    const w = ratio * h;
    if (Math.abs(w - Math.round(w)) < 0.01) return `${Math.round(w)}:${h}`;
  }
  return `${ratio.toFixed(2)}:1`;
}

/**
 * Crops whose ratio no longer matches their field, grouped by field:
 * `{ kind, slug, path, table, ratio, count, ids }`.
 */
export async function findStaleCrops(db, templates) {
  const { storage, effectiveFields, fileUse } = await contentModules();
  const found = [];
  for (const [kind, group] of [
    ['collection', templates.collections],
    ['global', templates.globals],
    ['block', templates.blocks]
  ]) {
    for (const [slug, template] of Object.entries(group ?? {})) {
      const fields = effectiveFields(kind, template);
      const main = storage.mainTable(kind, slug);
      for (const target of lockedFileFields(storage, fileUse, main, fields)) {
        const exists = await db.run(
          sql`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ${target.table}`
        );
        if (!(exists.rows || []).length) continue;
        const columns = await db.run(sql.raw(`PRAGMA table_info("${target.table}")`));
        if (!(columns.rows || []).some((row) => row.name === 'crop')) continue;

        const r = await db.run(
          sql`SELECT id, crop FROM ${sql.identifier(target.table)} WHERE crop IS NOT NULL`
        );
        const stale = (r.rows || []).filter((row) => {
          const crop = fileUse.parseUsageCrop(row.crop);
          return crop && !fileUse.cropFits(crop, target.option);
        });
        if (stale.length) {
          found.push({
            kind,
            slug,
            path: target.path,
            table: target.table,
            ratio: ratioLabel(target.option.aspectRatio),
            count: stale.length,
            ids: stale.map((row) => row.id)
          });
        }
      }
    }
  }
  return found;
}

/** Clear the given stale crops. The site already shows those uses uncropped. */
export async function clearStaleCrops(db, found) {
  for (const entry of found) {
    for (const id of entry.ids) {
      await db.run(sql`UPDATE ${sql.identifier(entry.table)} SET crop = NULL WHERE id = ${id}`);
    }
  }
}
