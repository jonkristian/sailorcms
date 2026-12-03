import { db } from '../../db/index.server';
import * as schema from '$sailor/generated/schema';
import { sql } from 'drizzle-orm';
import { labelsOf } from '../../content/rows.server';
import { childTableName } from '../../utils/string';

export type JunctionValue = { id: string; title: string };

/**
 * Read a many-to-many field's current value for the admin editors, for any
 * number of owners at once.
 *
 * Ordered by the junction's own `sort`, and re-projected onto that order —
 * `IN (...)` returns rows however the planner likes. The round-trip matters:
 * saving rewrites `sort` from the order the picker hands back, so loading
 * unordered would let an untouched save scramble the sequence.
 *
 * `ownerIds` must be the ids the writer anchors on: the `_locales` row id for
 * localized entities, the main row id otherwise.
 *
 * Two queries regardless of owner count, so list views don't turn into an N+1.
 */
export async function loadJunctionValuesForOwners(
  ownerSlug: string,
  ownerKey: 'global_id' | 'collection_id' | 'block_id',
  ownerIds: string[],
  fieldName: string,
  fieldDef: any
): Promise<Map<string, JunctionValue[]>> {
  const empty = new Map<string, JunctionValue[]>();
  const relation = fieldDef?.relation;
  if (relation?.type !== 'many-to-many' || ownerIds.length === 0) return empty;

  const junctionTableName = relation.through || childTableName(`junction_${ownerSlug}`, fieldName);
  if (!(schema as any)[junctionTableName]) return empty;

  const target = relation.targetGlobal
    ? (['global', relation.targetGlobal] as const)
    : relation.targetCollection
      ? (['collection', relation.targetCollection] as const)
      : null;
  if (!target) return empty;

  try {
    const edges = await db.run(
      sql`SELECT ${sql.identifier(ownerKey)} AS owner_id, target_id
          FROM ${sql.identifier(junctionTableName)}
          WHERE ${sql.identifier(ownerKey)} IN (${sql.join(
            ownerIds.map((id) => sql`${id}`),
            sql`, `
          )})
          ORDER BY ${sql.identifier(ownerKey)}, "sort"`
    );
    const edgeRows = (edges.rows || []) as Array<{ owner_id: string; target_id: string }>;
    if (edgeRows.length === 0) return empty;

    // Titles from the target's translation when it's localized; deleted targets drop out
    const labels = await labelsOf(target[0], target[1], [
      ...new Set(edgeRows.map((row) => row.target_id))
    ]);
    const byId = new Map([...labels].map(([id, label]) => [id, { id, title: label.title ?? '' }]));

    const result = new Map<string, JunctionValue[]>();
    for (const row of edgeRows) {
      const target = byId.get(row.target_id);
      if (!target) continue;
      const bucket = result.get(row.owner_id);
      if (bucket) bucket.push(target);
      else result.set(row.owner_id, [target]);
    }
    return result;
  } catch {
    return empty;
  }
}

/** Single-owner convenience over {@link loadJunctionValuesForOwners}. */
export async function loadJunctionValues(
  ownerSlug: string,
  ownerKey: 'global_id' | 'collection_id' | 'block_id',
  ownerId: string,
  fieldName: string,
  fieldDef: any
): Promise<JunctionValue[]> {
  const byOwner = await loadJunctionValuesForOwners(
    ownerSlug,
    ownerKey,
    [ownerId],
    fieldName,
    fieldDef
  );
  return byOwner.get(ownerId) ?? [];
}
