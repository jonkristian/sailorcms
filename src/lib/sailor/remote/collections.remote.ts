import { command, query, getRequestEvent } from '$app/server';
import { resolveHomeTarget, saveHomeItem } from 'sailorcms/core/settings/home.server';
import { homeCollections } from 'sailorcms/core/settings/home';
import { db } from 'sailorcms/core/db/index.server';
import { and, asc, count, desc, eq, inArray, sql } from 'drizzle-orm';
import * as schema from '$sailor/generated/schema';
import { fieldConfigurations } from '$sailor/generated/fields';
import { ensureUniqueSlug } from 'sailorcms/core/utils/slug';
import { getCollections, getContentSettings } from 'sailorcms/utils/data/collections';
import { liveOnly } from 'sailorcms/core/db/soft-delete';
import { canReadContent, resolveTarget } from 'sailorcms/core/data/content-target.server';
import { resolveRelationTables } from 'sailorcms/utils/data/loaders/relation-filter';

/**
 * Find a non-colliding slug for a given collection/global table.
 * Appends -2, -3, etc. until the slug is free (ignoring `excludeId`).
 */
export const getUniqueSlug = query(
  'unchecked',
  async ({
    entityType,
    slug,
    excludeId
  }: {
    entityType: string;
    slug: string;
    excludeId?: string | null;
  }) => {
    if (!slug) return { success: true, slug };
    if (!/^[a-zA-Z0-9_-]+$/.test(entityType)) {
      return { success: false, error: 'Invalid entity type' };
    }
    const table = schema[entityType as keyof typeof schema] as any;
    if (!table || !table.slug) return { success: true, slug };

    const candidate = await ensureUniqueSlug({ table, slug, excludeId });
    return { success: true, slug: candidate };
  }
);

export const getCollectionItems = command(
  'unchecked',
  async ({ collection }: { collection: string }) => {
    try {
      // Validate collection format
      const collectionPattern = /^[a-zA-Z0-9_-]+$/;
      if (!collectionPattern.test(collection)) {
        return { success: false, error: 'Invalid collection format' };
      }

      // Fetch items from the collection table
      const collectionTable = schema[`collection_${collection}` as keyof typeof schema];
      if (!collectionTable) {
        return { success: false, error: `Collection table for '${collection}' not found` };
      }

      // For localized collections, title + sort live on `_locales` (and main's
      // copies may have been dropped by `doctor --fix`). Pull them via JOIN at
      // the default locale; otherwise use main directly.
      const isLocalized =
        (fieldConfigurations as any).collections?.[collection]?.localized === true;
      const localesTable = isLocalized
        ? (schema[`collection_${collection}_locales` as keyof typeof schema] as any)
        : null;
      const defaultLocale = isLocalized ? getContentSettings().defaultLocale : null;

      const result =
        isLocalized && localesTable && defaultLocale
          ? await db
              .select({
                id: (collectionTable as any).id,
                title: localesTable.title
              })
              .from(collectionTable)
              .innerJoin(
                localesTable,
                and(
                  eq(localesTable[`${collection}_id`], (collectionTable as any).id),
                  eq(localesTable.locale, defaultLocale)
                )
              )
              .orderBy(asc(localesTable.sort), desc((collectionTable as any).created_at))
          : await db
              .select({
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                id: (collectionTable as any).id,
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                title: (collectionTable as any).title
              })
              .from(collectionTable)
              .orderBy(
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                asc((collectionTable as any).sort),
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                desc((collectionTable as any).created_at)
              );

      const items = result.map((row: any) => ({
        id: row.id,
        title: row.title
      }));

      return { success: true, items };
    } catch (error) {
      console.error('Failed to fetch collection items:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch collection items'
      };
    }
  }
);

/**
 * Get collection fields/schema for WordPress import and other tools
 */
export const getCollectionFields = command(
  'unchecked',
  async ({ collection }: { collection: string }) => {
    try {
      // Validate collection format
      const collectionPattern = /^[a-zA-Z0-9_-]+$/;
      if (!collectionPattern.test(collection)) {
        return { success: false, error: 'Invalid collection format' };
      }

      // Get collection type
      const collectionType = await db.query.collectionTypes.findFirst({
        where: (collectionTypes: any, { eq }: any) => eq(collectionTypes.slug, collection)
      });

      if (!collectionType) {
        return { success: false, error: 'Collection not found' };
      }

      // Parse schema to get fields
      const schema = JSON.parse(collectionType.schema);
      const fieldsData = schema.properties || schema;

      // Transform fields into a usable format
      const fields = Object.entries(fieldsData).map(([key, field]: [string, any]) => ({
        key,
        type: field.type || 'text',
        label: field.title || key,
        required: field.required || false,
        ...field
      }));

      return { success: true, fields };
    } catch (error) {
      console.error('Failed to fetch collection fields:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch collection fields'
      };
    }
  }
);

/**
 * Get specific collection item for payload preview
 */
export const getCollectionItem = command(
  'unchecked',
  async ({ collection, id }: { collection: string; id: string }) => {
    try {
      // Validate inputs
      const collectionPattern = /^[a-zA-Z0-9_-]+$/;
      if (!collectionPattern.test(collection)) {
        return { success: false, error: 'Invalid collection format' };
      }

      // Get the item from collection table
      const collectionTable = schema[`collection_${collection}` as keyof typeof schema];
      if (!collectionTable) {
        return { success: false, error: `Collection table for '${collection}' not found` };
      }

      const result = await db
        .select()
        .from(collectionTable)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .where(eq((collectionTable as any).id, id))
        .limit(1);

      if (result.length === 0) {
        return { success: false, error: 'Item not found' };
      }

      return { success: true, item: result[0] };
    } catch (error) {
      console.error('Failed to fetch collection item:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch collection item'
      };
    }
  }
);

/** One row in the editor's item list. */
export type ItemListEntry = {
  id: string;
  title: string | null;
  status: string | null;
  updated_at: Date | string | null;
};

/**
 * A collection's items for the list beside the editor: most recently updated first,
 * optionally narrowed by title. Localized collections list the default locale's titles.
 */
export const listCollectionItems = query(
  'unchecked',
  async ({
    collectionSlug,
    search,
    limit = 50
  }: {
    collectionSlug: string;
    search?: string;
    limit?: number;
  }): Promise<{ success: boolean; items: ItemListEntry[] }> => {
    if (!(await canReadContent())) return { success: false, items: [] };
    const target = resolveTarget({ targetCollection: collectionSlug });
    if (!target) return { success: false, items: [] };

    const { mainTable, localesTable, usesLocales, joinCondition } = target;
    const { titleColumn, statusColumn, updatedColumn } = target;
    const conditions: any[] = [liveOnly(mainTable)];
    if (search?.trim()) {
      conditions.push(sql`lower(${titleColumn}) like lower(${`%${search.trim()}%`})`);
    }
    const columns = {
      id: mainTable.id,
      title: titleColumn,
      status: statusColumn ?? sql<null>`null`,
      updated_at: updatedColumn
    };
    const from = usesLocales
      ? db.select(columns).from(mainTable).innerJoin(localesTable, joinCondition)
      : db.select(columns).from(mainTable);
    const rows = await (from as any)
      .where(and(...conditions))
      .orderBy(desc(updatedColumn))
      .limit(Math.min(Math.max(limit, 1), 200));

    return { success: true, items: rows as ItemListEntry[] };
  }
);

export type RelatedEntry = ItemListEntry & {
  /** The labels of the relations it shares with the item, e.g. "Categories" or "Tags". */
  shares: string[];
  /** Whether it has the same author too. */
  author: boolean;
};

/**
 * Items related to one: those sharing many-to-many links (e.g. categories) or tags with it,
 * the most shared first, with the same author counting a little extra.
 */
export const listRelatedItems = query(
  'unchecked',
  async ({
    collectionSlug,
    itemId
  }: {
    collectionSlug: string;
    itemId: string;
  }): Promise<{ success: boolean; items: RelatedEntry[] }> => {
    if (!(await canReadContent())) return { success: false, items: [] };
    const target = resolveTarget({ targetCollection: collectionSlug });
    if (!target) return { success: false, items: [] };
    const { mainTable, localesTable, usesLocales, joinCondition } = target;

    // Junctions and tags point at the default language's row of a translated item
    let ownerId = itemId;
    if (usesLocales) {
      const [row] = await db
        .select({ id: localesTable.id })
        .from(mainTable)
        .innerJoin(localesTable, joinCondition)
        .where(eq(mainTable.id, itemId))
        .limit(1);
      if (!row) return { success: true, items: [] };
      ownerId = row.id;
    }

    // Owner id -> how much it shares, and what
    const found = new Map<string, { score: number; shares: Set<string> }>();
    const share = (owner: string, label: string, times: number) => {
      if (owner === ownerId) return;
      const entry = found.get(owner) ?? { score: 0, shares: new Set<string>() };
      entry.score += times;
      entry.shares.add(label);
      found.set(owner, entry);
    };

    const fields = (fieldConfigurations as any).collections?.[collectionSlug]?.fields ?? {};
    for (const [key, field] of Object.entries(fields) as [string, any][]) {
      if (field?.type !== 'relation' || field.relation?.type !== 'many-to-many') continue;
      const tables = resolveRelationTables('collection', collectionSlug, key, fields);
      const junction = tables && (schema as any)[tables.junctionTable];
      if (!junction) continue;
      const mine = await db
        .select({ id: junction.target_id })
        .from(junction)
        .where(eq(junction[tables.ownerKey], ownerId));
      if (!mine.length) continue;
      const rows = await db
        .select({ owner: junction[tables.ownerKey], total: count() })
        .from(junction)
        .where(
          inArray(
            junction.target_id,
            mine.map((row: any) => row.id)
          )
        )
        .groupBy(junction[tables.ownerKey]);
      for (const row of rows) share(row.owner, field.label || key, Number(row.total));
    }

    const tagField = Object.entries(fields).find(
      ([, field]: [string, any]) => field?.type === 'tags'
    );
    if (tagField) {
      const type = `collection_${collectionSlug}`;
      const { taggables } = schema as any;
      const mine = await db
        .select({ id: taggables.tag_id })
        .from(taggables)
        .where(and(eq(taggables.taggable_type, type), eq(taggables.taggable_id, ownerId)));
      if (mine.length) {
        const rows = await db
          .select({ owner: taggables.taggable_id, total: count() })
          .from(taggables)
          .where(
            and(
              eq(taggables.taggable_type, type),
              inArray(
                taggables.tag_id,
                mine.map((row: any) => row.id)
              )
            )
          )
          .groupBy(taggables.taggable_id);
        const label = (tagField[1] as any).label || tagField[0];
        for (const row of rows) share(row.owner, label, Number(row.total));
      }
    }
    if (!found.size) return { success: true, items: [] };

    const ownerColumn = usesLocales ? localesTable.id : mainTable.id;
    const columns = {
      id: mainTable.id,
      owner: ownerColumn,
      title: target.titleColumn,
      status: target.statusColumn ?? sql<null>`null`,
      updated_at: target.updatedColumn,
      author: mainTable.author ?? sql<null>`null`
    };
    const from = usesLocales
      ? db.select(columns).from(mainTable).innerJoin(localesTable, joinCondition)
      : db.select(columns).from(mainTable);
    const rows = (await (from as any).where(
      and(liveOnly(mainTable), inArray(ownerColumn, [...found.keys()]))
    )) as Array<ItemListEntry & { owner: string; author: string | null }>;

    const [current] = (await db
      .select({ author: mainTable.author ?? sql<null>`null` })
      .from(mainTable)
      .where(eq(mainTable.id, itemId))
      .limit(1)) as Array<{ author: string | null }>;

    const items = rows
      .filter((row) => row.id !== itemId)
      .map((row) => {
        const entry = found.get(row.owner)!;
        const author = !!current?.author && row.author === current.author;
        return {
          id: row.id,
          title: row.title,
          status: row.status,
          updated_at: row.updated_at,
          shares: [...entry.shares],
          author,
          score: entry.score + (author ? 1 : 0)
        };
      })
      .sort(
        (a, b) =>
          b.score - a.score ||
          new Date(b.updated_at ?? 0).getTime() - new Date(a.updated_at ?? 0).getTime()
      )
      .slice(0, 50)
      .map(({ score: _score, ...entry }) => entry);

    return { success: true, items };
  }
);

/**
 * The home page, for the editor's switch and the lists' badge: its collection and item
 * id, whether set in the admin or declared by slug in templates/settings.ts.
 */
export const getHomePage = query(async () => {
  if (!(await canReadContent())) return null;
  const target = await resolveHomeTarget();
  if (!target) return null;
  if (target.itemId) return { collectionSlug: target.collectionSlug, itemId: target.itemId };
  const item = (await getCollections(target.collectionSlug, { itemSlug: target.itemSlug })) as {
    id?: string;
  } | null;
  return item?.id ? { collectionSlug: target.collectionSlug, itemId: item.id } : null;
});

/** Make an item the home page, or with `itemId: null` go back to the declared one. */
export const setHomePage = command(
  'unchecked',
  async ({ collectionSlug, itemId }: { collectionSlug: string; itemId: string | null }) => {
    const { locals } = getRequestEvent();
    if (!(await locals.security.hasPermission('update', 'content'))) {
      return { success: false, error: 'Permission denied' };
    }
    if (!homeCollections().includes(collectionSlug)) {
      return { success: false, error: 'This collection has no home page' };
    }
    await saveHomeItem(itemId ? { collectionSlug, itemId } : null);
    getHomePage().refresh();
    return { success: true };
  }
);
