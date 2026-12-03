// SvelteKit remote functions for global management.
//
// `saveGlobal` and `saveGlobals` hand every save to the save module
// (`core/content/save.server.ts`). The other commands here (tags, status,
// delete, reorder, restore) remain inline.
//
// Tag and status commands accept an optional `locale` so they can target the
// right `_locales` row on localized globals — see `resolveLocaleScope` below.

import { command, getRequestEvent } from '$app/server';
import { can } from 'sailorcms/core/security.server';
import { TagService } from 'sailorcms/core/services/tag.server';
import { db } from 'sailorcms/core/db/index.server';
import { eq, sql, and } from 'drizzle-orm';
import * as schema from '$sailor/generated/schema';
import { fieldConfigurations } from '$sailor/generated/fields';
import { getCurrentTimestampSeconds } from 'sailorcms/core/utils/date';
import { log } from 'sailorcms/core/utils/logger';
import { SearchIndexService } from 'sailorcms/core/services/search-index.server';
import { getContentSettings } from 'sailorcms/utils/data/collections';
import { saveEntity, saveMany } from 'sailorcms/core/content/save.server';

/**
 * For the tag/status commands below — given a global slug + main row id, look
 * up the `_locales` row id for the requested locale so writes target the
 * correct scope. For non-localized globals it's a no-op that returns the
 * main row id + the legacy `global_<slug>` taggable type.
 *
 * Throws if a localized global has no translation yet for the requested
 * locale — tagging or status-flipping a translation that doesn't exist would
 * silently orphan data. The admin UI surfaces the error.
 */
async function resolveLocaleScope(
  globalSlug: string,
  mainItemId: string,
  locale?: string
): Promise<{
  isLocalized: boolean;
  taggableType: string;
  entityId: string;
  currentLocale: string | null;
}> {
  const isLocalized = (fieldConfigurations as any).globals?.[globalSlug]?.localized === true;
  if (!isLocalized) {
    return {
      isLocalized: false,
      taggableType: `global_${globalSlug}`,
      entityId: mainItemId,
      currentLocale: null
    };
  }

  const { defaultLocale } = getContentSettings();
  const currentLocale = locale || defaultLocale;
  if (!currentLocale) {
    throw new Error(
      `Localized global '${globalSlug}' needs content.i18n.default set in templates/settings.ts`
    );
  }

  const localesTable = (schema as any)[`global_${globalSlug}_locales`];
  if (!localesTable) {
    throw new Error(`Localized global '${globalSlug}' missing locales table — run db:update`);
  }
  const fkField = `${globalSlug}_id`;
  const rows = await db
    .select({ id: localesTable.id })
    .from(localesTable)
    .where(and(eq(localesTable[fkField], mainItemId), eq(localesTable.locale, currentLocale)))
    .limit(1);

  if (rows.length === 0) {
    throw new Error(
      `Global '${globalSlug}' has no translation for locale '${currentLocale}' — save the translation first.`
    );
  }

  return {
    isLocalized: true,
    taggableType: `global_${globalSlug}`,
    entityId: rows[0].id as string,
    currentLocale
  };
}

/**
 * Update tags for a global item
 */
export const updateGlobalItemTags = command(
  'unchecked',
  async ({
    globalSlug,
    itemId,
    tags,
    locale
  }: {
    globalSlug: string;
    itemId: string;
    tags: string[];
    /** For localized globals — defaults to `content.i18n.default`. */
    locale?: string;
  }) => {
    if (!(await can('update', 'content'))) return { success: false, error: 'Forbidden' };
    if (!globalSlug || !itemId || !Array.isArray(tags)) {
      return { success: false, error: 'Global slug, item ID, and tags are required' };
    }

    try {
      const scope = await resolveLocaleScope(globalSlug, itemId, locale);
      await TagService.tagEntity(scope.taggableType, scope.entityId, tags);
      await SearchIndexService.onSaveSafe(
        'global',
        globalSlug,
        itemId,
        scope.currentLocale ?? undefined
      );

      return { success: true, message: 'Tags updated successfully' };
    } catch (error) {
      log.error('Failed to update global item tags', {}, error as Error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update global item tags'
      };
    }
  }
);

/**
 * Add tags to a global item
 */
export const addGlobalItemTags = command(
  'unchecked',
  async ({
    globalSlug,
    itemId,
    tags,
    locale
  }: {
    globalSlug: string;
    itemId: string;
    tags: string[];
    /** For localized globals — defaults to `content.i18n.default`. */
    locale?: string;
  }) => {
    if (!(await can('update', 'content'))) return { success: false, error: 'Forbidden' };
    if (!globalSlug || !itemId || !Array.isArray(tags) || tags.length === 0) {
      return { success: false, error: 'Global slug, item ID, and tags are required' };
    }

    try {
      const scope = await resolveLocaleScope(globalSlug, itemId, locale);
      const currentTags = await TagService.getTagsForEntity(scope.taggableType, scope.entityId);
      const currentTagNames = currentTags.map((tag) => tag.name);
      const allTagNames = [...new Set([...currentTagNames, ...tags])]; // Deduplicate

      await TagService.tagEntity(scope.taggableType, scope.entityId, allTagNames);
      await SearchIndexService.onSaveSafe(
        'global',
        globalSlug,
        itemId,
        scope.currentLocale ?? undefined
      );

      return { success: true, message: `${tags.length} tag(s) added successfully` };
    } catch (error) {
      log.error('Failed to add tags to global item', {}, error as Error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to add tags to global item'
      };
    }
  }
);

/**
 * Remove tags from a global item
 */
export const removeGlobalItemTags = command(
  'unchecked',
  async ({
    globalSlug,
    itemId,
    tags,
    locale
  }: {
    globalSlug: string;
    itemId: string;
    tags: string[];
    /** For localized globals — defaults to `content.i18n.default`. */
    locale?: string;
  }) => {
    if (!(await can('update', 'content'))) return { success: false, error: 'Forbidden' };
    if (!globalSlug || !itemId || !Array.isArray(tags) || tags.length === 0) {
      return { success: false, error: 'Global slug, item ID, and tags are required' };
    }

    try {
      const scope = await resolveLocaleScope(globalSlug, itemId, locale);
      const currentTags = await TagService.getTagsForEntity(scope.taggableType, scope.entityId);
      const currentTagNames = currentTags.map((tag) => tag.name);
      const remainingTagNames = currentTagNames.filter((tagName) => !tags.includes(tagName));

      await TagService.tagEntity(scope.taggableType, scope.entityId, remainingTagNames);
      await SearchIndexService.onSaveSafe(
        'global',
        globalSlug,
        itemId,
        scope.currentLocale ?? undefined
      );

      return { success: true, message: `${tags.length} tag(s) removed successfully` };
    } catch (error) {
      log.error('Failed to remove tags from global item', {}, error as Error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to remove tags from global item'
      };
    }
  }
);

/**
 * Delete a global item
 */
export const deleteGlobalItem = command(
  'unchecked',
  async ({ globalSlug, itemId }: { globalSlug: string; itemId: string }) => {
    const { locals } = getRequestEvent();

    if (!locals.user?.id) {
      return { success: false, error: 'Unauthorized' };
    }

    if (!globalSlug || !itemId) {
      return { success: false, error: 'Global slug and item ID are required' };
    }

    try {
      const globalTable = schema[`global_${globalSlug}` as keyof typeof schema];
      if (!globalTable) {
        return { success: false, error: `Global table for '${globalSlug}' not found` };
      }

      // Get the item to check permissions
      const item = await db
        .select()
        .from(globalTable)
        .where(eq((globalTable as any).id, itemId))
        .limit(1);

      if (item.length === 0) {
        return { success: false, error: 'Item not found' };
      }

      // Check delete permissions
      const canDelete = await locals.security.hasPermission('delete', 'content');

      if (!canDelete) {
        return {
          success: false,
          error: 'Access denied: You do not have permission to delete content'
        };
      }

      // Soft-delete: keep the row, mark it. Restore via the recovery view.
      await db
        .update(globalTable)
        .set({
          deleted_at: new Date(),
          deleted_by: locals.user?.id ?? null,
          updated_at: new Date()
        } as any)
        .where(eq((globalTable as any).id, itemId));
      await SearchIndexService.onDeleteSafe('global', globalSlug, itemId);

      return { success: true };
    } catch (error) {
      log.error('Error deleting global item', {}, error as Error);
      return { success: false, error: 'Failed to delete item' };
    }
  }
);

/**
 * Update only the `status` field on a single repeatable-global row. Used by
 * the inline-list status toggle in the admin UI — surgical write so flipping a
 * row's status from the list doesn't overwrite unsaved edits on other fields
 * in the same item.
 */
export const updateGlobalItemStatus = command(
  'unchecked',
  async ({
    globalSlug,
    itemId,
    status,
    locale
  }: {
    globalSlug: string;
    itemId: string;
    status: string;
    /** For localized globals — defaults to `content.i18n.default`. Status lives on `_locales` for localized globals (per-translation publish state). */
    locale?: string;
  }) => {
    const { locals } = getRequestEvent();

    if (!locals.user?.id) {
      return { success: false, error: 'Unauthorized' };
    }

    if (!globalSlug || !itemId || !status) {
      return { success: false, error: 'Global slug, item ID and status are required' };
    }

    const canUpdate = await locals.security.hasPermission('update', 'content');
    if (!canUpdate) {
      return { success: false, error: 'You do not have permission to update content' };
    }

    const table = (schema as any)[`global_${globalSlug}`];
    if (!table) {
      return { success: false, error: `Global table for '${globalSlug}' not found` };
    }

    try {
      const isLocalized = (fieldConfigurations as any).globals?.[globalSlug]?.localized === true;

      if (isLocalized) {
        // Status is on `_locales` for localized globals — update that row's
        // status for the requested locale, leaving other locales untouched.
        const { defaultLocale } = getContentSettings();
        const currentLocale = locale || defaultLocale;
        if (!currentLocale) {
          return {
            success: false,
            error: `Localized global '${globalSlug}' needs content.i18n.default set in templates/settings.ts`
          };
        }
        const localesTable = (schema as any)[`global_${globalSlug}_locales`];
        if (!localesTable) {
          return {
            success: false,
            error: `Localized global '${globalSlug}' missing locales table — run db:update`
          };
        }
        const fkField = `${globalSlug}_id`;
        await db
          .update(localesTable)
          .set({
            status,
            updated_at: new Date(),
            last_modified_by: locals.user.id
          } as any)
          .where(and(eq(localesTable[fkField], itemId), eq(localesTable.locale, currentLocale)));
        await SearchIndexService.onSaveSafe('global', globalSlug, itemId, currentLocale);
      } else {
        await db
          .update(table)
          .set({
            status,
            updated_at: new Date(),
            last_modified_by: locals.user.id
          } as any)
          .where(eq((table as any).id, itemId));
        await SearchIndexService.onSaveSafe('global', globalSlug, itemId);
      }
      return { success: true };
    } catch (error) {
      log.error('Failed to update global item status', {}, error as Error);
      return { success: false, error: 'Failed to update status' };
    }
  }
);

/**
 * Reorder global items with drag & drop support
 */
export const reorderGlobalItems = command(
  'unchecked',
  async ({
    globalSlug,
    items,
    locale
  }: {
    globalSlug: string;
    items: Array<{ id: string; parent_id?: string | null }>;
    /** For localized globals — defaults to `content.i18n.default`. Sort + parent_id live on `_locales` (per-locale tree structure). */
    locale?: string;
  }) => {
    const { locals } = getRequestEvent();

    if (!locals.user?.id) {
      return { success: false, error: 'Unauthorized' };
    }

    if (!globalSlug || !Array.isArray(items) || items.length === 0) {
      return { success: false, error: 'Global slug and items array are required' };
    }

    const canUpdate = await locals.security.hasPermission('update', 'content');
    if (!canUpdate) {
      return { success: false, error: 'You do not have permission to update content' };
    }

    try {
      const isLocalized = (fieldConfigurations as any).globals?.[globalSlug]?.localized === true;

      if (isLocalized) {
        // For localized globals, sort + parent_id live on the `_locales` row
        // for the current locale (each translation has its own tree). The
        // `items` array carries main row ids; we update the locale row's
        // sort/parent_id keyed on (main_id, locale).
        const { defaultLocale } = getContentSettings();
        const currentLocale = locale || defaultLocale;
        if (!currentLocale) {
          return {
            success: false,
            error: `Localized global '${globalSlug}' needs content.i18n.default set in templates/settings.ts`
          };
        }
        const localesTable = (schema as any)[`global_${globalSlug}_locales`];
        if (!localesTable) {
          return {
            success: false,
            error: `Localized global '${globalSlug}' missing locales table — run db:update`
          };
        }
        const fkField = `${globalSlug}_id`;
        await db.transaction(async (tx: any) => {
          for (let i = 0; i < items.length; i++) {
            const item = items[i];
            await tx
              .update(localesTable)
              .set({
                sort: i,
                parent_id: item.parent_id || null,
                updated_at: new Date(),
                last_modified_by: locals.user!.id
              } as any)
              .where(
                and(eq(localesTable[fkField], item.id), eq(localesTable.locale, currentLocale))
              );
          }
        });
      } else {
        await db.transaction(async (tx: any) => {
          for (let i = 0; i < items.length; i++) {
            const item = items[i];
            await tx.run(
              sql`UPDATE ${sql.identifier(`global_${globalSlug}`)}
                  SET sort = ${i}, parent_id = ${item.parent_id || null}, updated_at = ${getCurrentTimestampSeconds()}
                  WHERE id = ${item.id}`
            );
          }
        });
      }

      return { success: true };
    } catch (error) {
      log.error('Error reordering global items', {}, error as Error);
      return { success: false, error: 'Failed to reorder items' };
    }
  }
);

type SaveRequest = {
  globalSlug: string;
  /** The item id. Flat globals ignore it; a new item sends the id it made. */
  itemId?: string;
  data: Record<string, unknown>;
  /** For localized globals: the translation to write. Defaults to the default locale. */
  locale?: string;
};

async function saver() {
  const { locals } = getRequestEvent();
  const [create, update] = await Promise.all([can('create', 'content'), can('update', 'content')]);
  return { user: locals.user, allow: { create, update } };
}

/**
 * Save a global item, any data type: create or update, with its arrays,
 * files, relations and tags. Fields left out of `data` are not touched.
 */
export const saveGlobal = command(
  'unchecked',
  async ({ globalSlug, itemId, data, locale }: SaveRequest) => {
    const { user, allow } = await saver();
    if (!user?.id) return { success: false as const, error: 'Unauthorized' };
    if (!allow.create && !allow.update) return { success: false as const, error: 'Forbidden' };
    return await saveEntity({
      kind: 'global',
      slug: globalSlug,
      id: itemId,
      data,
      locale,
      user,
      allow
    });
  }
);

/** Save several items of one global together: all of them, or none. */
export const saveGlobals = command(
  'unchecked',
  async ({
    globalSlug,
    items,
    locale
  }: {
    globalSlug: string;
    /** Each item's values, with its id. */
    items: Array<Record<string, unknown> & { id: string }>;
    locale?: string;
  }) => {
    const { user, allow } = await saver();
    if (!user?.id) return { success: false as const, error: 'Unauthorized' };
    if (!allow.create && !allow.update) return { success: false as const, error: 'Forbidden' };
    if (!globalSlug || !Array.isArray(items)) {
      return { success: false as const, error: 'Global slug and items are required' };
    }
    return await saveMany(
      items.map((item) => ({
        kind: 'global' as const,
        slug: globalSlug,
        id: item.id,
        data: item,
        locale,
        user,
        allow
      }))
    );
  }
);

/**
 * Restore a soft-deleted global item. Re-instates at the end of the list with
 * neutral position; user re-organizes if needed.
 */
export const restoreGlobalItem = command(
  'unchecked',
  async ({ globalSlug, itemId }: { globalSlug: string; itemId: string }) => {
    const { locals } = getRequestEvent();

    if (!globalSlug || !itemId) {
      return { success: false, error: 'Global slug and item ID are required' };
    }

    const canUpdate = await locals.security.hasPermission('update', 'content');
    if (!canUpdate) {
      return { success: false, error: 'You do not have permission to restore content' };
    }

    try {
      const globalTable = schema[`global_${globalSlug}` as keyof typeof schema];
      if (!globalTable) {
        return { success: false, error: `Global '${globalSlug}' not found` };
      }

      const [maxRow] = await db
        .select({ max: sql<number>`coalesce(max(${(globalTable as any).sort}), 0)` })
        .from(globalTable);
      const nextSort = (maxRow?.max ?? 0) + 1;

      await db
        .update(globalTable)
        .set({
          deleted_at: null,
          deleted_by: null,
          parent_id: null,
          sort: nextSort,
          updated_at: new Date()
        } as any)
        .where(eq((globalTable as any).id, itemId));

      await SearchIndexService.onSaveSafe('global', globalSlug, itemId);

      return { success: true, message: 'Item restored' };
    } catch (error) {
      log.error('Failed to restore global item', {}, error as Error);
      return { success: false, error: 'Failed to restore item' };
    }
  }
);
