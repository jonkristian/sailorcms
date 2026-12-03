import { db } from 'sailorcms/core/db/index.server';
import { eq, sql } from 'drizzle-orm';
import * as schema from '$sailor/generated/schema';
import { resolveItem } from 'sailorcms/core/content/rows.server';
import { log } from 'sailorcms/core/utils/logger';
import { childTableName } from 'sailorcms/core/utils/string';
import { loadFileFields } from './file-loader';
import { loadArrayFields } from './array-loader';
import { fieldsOf } from 'sailorcms/core/content/definitions';

export type RelationStatus = 'published' | 'draft' | 'all';

/**
 * How many levels of nested relations to resolve before stopping.
 *
 * Relations can point both ways — a collection with a many-to-many to a global
 * that declares a many-to-many back is a cycle, and following it recursively
 * never terminates. That shape is reachable with plain forward relations today;
 * it does not need a `reverse` field to occur.
 *
 * Hitting the cap degrades rather than fails: the related objects themselves are
 * still returned, only *their* nested relations are left unresolved, and a
 * warning names the entity so it is not silent.
 */
const MAX_RELATION_DEPTH = 3;

/** The kind and slug a relation field points at. */
function relationTargetOf(relation: any): { kind: 'global' | 'collection'; slug: string } | null {
  if (relation?.targetGlobal) return { kind: 'global', slug: relation.targetGlobal };
  if (relation?.targetCollection) return { kind: 'collection', slug: relation.targetCollection };
  return null;
}

/**
 * Callback type for loading nested content data
 * Each content type (block, global, collection) provides its own implementation
 */
export type LoadNestedContentFn = (
  item: any,
  targetSlug: string,
  targetSchema: Record<string, any>,
  loadFullFileObjects: boolean
) => Promise<void>;

/**
 * Load nested content with the correct loader based on content type
 * This allows any content type to load relations to any other content type
 */
async function loadNestedContent(
  item: any,
  targetSlug: string,
  targetSchema: Record<string, any>,
  loadFullFileObjects: boolean,
  contentType: 'block' | 'global' | 'collection',
  status: RelationStatus,
  depth: number = 0
): Promise<void> {
  const tablePrefix = `${contentType}_${targetSlug}`;
  const foreignKeyField =
    contentType === 'block'
      ? 'block_id'
      : contentType === 'collection'
        ? 'collection_id'
        : 'global_id';

  // Load file fields
  await loadFileFields(item, targetSchema, tablePrefix, loadFullFileObjects);

  // Load array fields
  await loadArrayFields(
    item,
    targetSchema,
    tablePrefix,
    foreignKeyField,
    loadFullFileObjects,
    status
  );

  // Load one-to-one and one-to-many relations (recursively with correct content type)
  await loadOneToXRelations(item, targetSchema, loadFullFileObjects, status, depth);

  // Load many-to-many relations (recursively with correct content type)
  await loadManyToManyRelations(
    item,
    targetSchema,
    targetSlug,
    foreignKeyField,
    loadFullFileObjects,
    status,
    depth
  );
}

/**
 * Load one-to-one and one-to-many relation fields
 */
export async function loadOneToXRelations(
  item: any,
  itemProperties: Record<string, any>,
  loadFullFileObjects: boolean = true,
  status: RelationStatus = 'published',
  depth: number = 0
): Promise<void> {
  for (const [fieldName, fieldDef] of Object.entries(itemProperties)) {
    const typedFieldDef = fieldDef as any;

    if (
      typedFieldDef.type === 'relation' &&
      (typedFieldDef.relation?.type === 'one-to-one' ||
        typedFieldDef.relation?.type === 'one-to-many')
    ) {
      const relationValue = item[fieldName];

      // Only process if we have a relation value (ID)
      if (relationValue && typeof relationValue === 'string') {
        try {
          const target = relationTargetOf(typedFieldDef.relation);
          if (!target) {
            console.warn(`Unknown target for relation ${fieldName}:`, typedFieldDef.relation);
            continue;
          }
          const relation = typedFieldDef.relation;
          const targetSlug = target.slug;

          // The related item, live and in the requested status: its
          // translation in this item's locale when localized
          const resolved = await resolveItem(
            target.kind,
            target.slug,
            { id: relationValue },
            {
              locale: item.locale,
              status,
              missing: 'fallback'
            }
          );
          const relatedResult = resolved ? [resolved.row] : [];

          if (relatedResult.length > 0) {
            const relatedObject = relatedResult[0];

            // Get the schema for the related object to load its nested data
            let targetSchema: Record<string, any> = {};
            let targetContentType: 'block' | 'global' | 'collection' = 'global';

            try {
              if (relation.targetGlobal) {
                targetContentType = 'global';
                targetSchema = fieldsOf('global', relation.targetGlobal);
              } else if (relation.targetCollection) {
                targetContentType = 'collection';
                targetSchema = fieldsOf('collection', relation.targetCollection);
              }

              // Recursively load nested content data for the related object using the correct loader
              if (Object.keys(targetSchema).length > 0) {
                if (depth + 1 >= MAX_RELATION_DEPTH) {
                  log.warn(
                    `Relation depth cap (${MAX_RELATION_DEPTH}) reached at '${targetSlug}' — nested relations left unresolved. Check for relations that point at each other.`
                  );
                } else {
                  await loadNestedContent(
                    relatedObject,
                    targetSlug,
                    targetSchema,
                    loadFullFileObjects,
                    targetContentType,
                    status,
                    depth + 1
                  );
                }
              }
            } catch (schemaError) {
              // If we can't load the schema, just use the object as-is
              log.warn(`Failed to load schema for ${targetSlug}`, {
                error: schemaError
              });
            }

            // Replace the ID with the full object
            item[fieldName] = relatedObject;
          } else {
            // Related object not found (or filtered out by liveOnly/status)
            item[fieldName] = null;
          }
        } catch (err) {
          const errorMessage = err instanceof Error ? err.message : 'Unknown error';
          console.error(
            `Failed to load ${typedFieldDef.relation?.type} relation for ${fieldName}:`,
            errorMessage
          );
          // Keep the original ID value on error
        }
      }
    }
  }
}

/**
 * Load many-to-many relation fields
 */
export async function loadManyToManyRelations(
  item: any,
  itemProperties: Record<string, any>,
  junctionTablePrefix: string,
  foreignKeyField: string,
  loadFullFileObjects: boolean = true,
  status: RelationStatus = 'published',
  depth: number = 0
): Promise<void> {
  for (const [fieldName, fieldDef] of Object.entries(itemProperties)) {
    const typedFieldDef = fieldDef as any;

    if (typedFieldDef.type === 'relation' && typedFieldDef.relation?.type === 'many-to-many') {
      try {
        const junctionTableName =
          typedFieldDef.relation.through ||
          childTableName(`junction_${junctionTablePrefix}`, fieldName);
        const junctionTable = schema[junctionTableName as keyof typeof schema] as any;

        if (!junctionTable) {
          console.warn(`Junction table '${junctionTableName}' not found in schema`);
          item[fieldName] = [];
          continue;
        }

        const relation = typedFieldDef.relation;
        const target = relationTargetOf(relation);
        if (!target) {
          console.warn(`Unknown target for relation ${fieldName}:`, relation);
          item[fieldName] = [];
          continue;
        }
        const targetSlug = target.slug;

        // Junctions key on the Owner: the translation when localized
        const parentId = item._localeId ?? item.id;
        const edges: Array<{ target_id: string; sort: number | null }> = await db
          .select({
            target_id: junctionTable.target_id,
            sort: junctionTable.sort ?? sql<null>`null`
          })
          .from(junctionTable)
          .where(eq(junctionTable[foreignKeyField], parentId));

        // Each target live and in the requested status, in this item's locale.
        // Ordered by the junction's own `sort`, then the target's, which is what
        // decides where every edge carries the default 0.
        const resolvedTargets = await Promise.all(
          edges.map((edge) =>
            resolveItem(
              target.kind,
              target.slug,
              { id: edge.target_id },
              {
                locale: item.locale,
                status,
                missing: 'fallback'
              }
            )
          )
        );
        const relationResult = edges
          .map((edge, i) => ({ edge, row: resolvedTargets[i]?.row }))
          .filter((entry) => entry.row)
          .sort(
            (a, b) =>
              Number(a.edge.sort ?? 0) - Number(b.edge.sort ?? 0) ||
              Number((a.row as any).sort ?? 0) - Number((b.row as any).sort ?? 0)
          )
          .map((entry) => entry.row);

        // Extract the target objects and recursively load their nested data
        const relatedObjects = await Promise.all(
          relationResult.map(async (row: any) => {
            // The target table data is in a nested object named after the table
            const relatedObject = row;

            // Get the actual schema definition for the target content type
            let targetSchema: Record<string, any> = {};
            let targetContentType: 'block' | 'global' | 'collection' = 'global';

            try {
              if (relation.targetGlobal) {
                targetContentType = 'global';
                targetSchema = fieldsOf('global', relation.targetGlobal);
              } else if (relation.targetCollection) {
                targetContentType = 'collection';
                targetSchema = fieldsOf('collection', relation.targetCollection);
              }

              // Load nested content data for the related object using the correct loader
              if (Object.keys(targetSchema).length > 0) {
                if (depth + 1 >= MAX_RELATION_DEPTH) {
                  log.warn(
                    `Relation depth cap (${MAX_RELATION_DEPTH}) reached at '${targetSlug}' — nested relations left unresolved. Check for relations that point at each other.`
                  );
                } else {
                  await loadNestedContent(
                    relatedObject,
                    targetSlug,
                    targetSchema,
                    loadFullFileObjects,
                    targetContentType,
                    status,
                    depth + 1
                  );
                }
              }
            } catch (schemaError) {
              // If we can't load the schema, just return the object as-is
              log.warn(`Failed to load schema for ${targetSlug}`, {
                error: schemaError
              });
            }

            return relatedObject;
          })
        );

        item[fieldName] = relatedObjects;
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Unknown error';
        console.error(`Failed to load many-to-many relation for ${fieldName}:`, errorMessage);
        item[fieldName] = [];
      }
    }
  }
}
