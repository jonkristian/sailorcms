// Helpers for the localized-prefill path — when a consumer opens a fresh
// translation, the loader returns the default-locale row as a starting
// draft (scalars + per-locale junctions + cloned blocks / nested arrays).
// These rows arrive with their original ids, but the save path uses
// `INSERT OR REPLACE` keyed on row id — so without fresh ids, the cloned
// rows would relocate off the source translation onto the new one (or
// produce surprise duplicates depending on FK shape).
//
// Shared between `collection-item.server.ts` (which has blocks +
// top-level array fields) and `global-item.server.ts` (top-level array
// fields only). Same recursion logic for both.

import { randomUUID } from 'crypto';

/**
 * Give a list of sibling rows fresh UUIDs, then recurse into each row's
 * nested arrays. A nestable array keeps its tree in `parent_id`, which points
 * at a sibling's id, so those are remapped to the new ids too.
 */
export function reidRows(rows: unknown[]): void {
  const remap = new Map<string, string>();
  const objects = rows.filter(
    (row): row is Record<string, any> => !!row && typeof row === 'object' && !Array.isArray(row)
  );
  for (const row of objects) {
    const newId = randomUUID();
    if (row.id) remap.set(String(row.id), newId);
    row.id = newId;
  }
  for (const row of objects) {
    if (row.parent_id && remap.has(String(row.parent_id))) {
      row.parent_id = remap.get(String(row.parent_id));
    }
    reidNestedRows(row);
  }
}

/**
 * Re-id every nested array of rows inside `obj` (see `reidRows`). The
 * caller assigns the top-level object's own id.
 */
export function reidNestedRows(obj: any): void {
  if (!obj || typeof obj !== 'object') return;
  for (const value of Object.values(obj)) {
    if (Array.isArray(value)) reidRows(value);
  }
}
