// The app's save module: the generated schema and definitions, with search,
// revisions and template hooks as the after-save steps, and redirects for
// URLs a save moves.

import { eq } from 'drizzle-orm';
import { db } from '../db/index.server';
import * as schema from '$sailor/generated/schema';
import { fieldConfigurations } from '$sailor/generated/fields';
import { forwardRelations } from '$sailor/generated/relations';
import { collectionDefinitions } from '$sailor/templates/collections';
import { globalDefinitions } from '$sailor/templates/globals';
import { SearchIndexService } from '../services/search-index.server';
import { RevisionsService } from '../services/revisions.server';
import { revisionsKeep } from './revision-policy';
import { runTemplateHook } from '../hooks/template-hooks';
import { getContentSettings } from '../settings/i18n';
import { log } from '../utils/logger';
import { createSaveModule, type SaveUser, type SavedEntity } from './save';
import { definitionOf } from './definitions';
import { loadStoredItem } from './stored-item.server';
import { localesTable, mainTable } from './storage';
import { watchMovedPaths } from '../redirects/moved-paths.server';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const tables = schema as Record<string, any>;

const templates: Record<string, Record<string, { hooks?: unknown }>> = {
  collection: collectionDefinitions,
  global: globalDefinitions
};

async function afterSave(saved: SavedEntity): Promise<void> {
  const { kind, slug, itemId, locale, user } = saved;
  if (kind === 'block') return;

  await SearchIndexService.onSaveSafe(kind, slug, itemId, locale ?? undefined);

  await recordRevision({ kind, slug, id: itemId, locale }, user);

  const hooks = templates[kind]?.[slug]?.hooks;
  if (hooks && saved.hooks) {
    try {
      const item = await savedRow(saved);
      await runTemplateHook(saved.created ? 'afterCreate' : 'afterUpdate', hooks as never, {
        item,
        slug,
        kind,
        user: user
          ? {
              id: user.id,
              email: user.email ?? '',
              name: user.name ?? '',
              role: user.role ?? ''
            }
          : null,
        locale: locale ?? undefined,
        log
      });
    } catch (error) {
      log.error('Template hook failed', { kind, slug, itemId }, error as Error);
    }
  }
}

/** An item to record a revision of: a collection item or a global, in one locale. */
export interface RevisionTarget {
  kind: 'collection' | 'global' | 'block';
  slug: string;
  id: string;
  locale: string | null;
}

/**
 * Record a revision of an item as it is now stored, when its template keeps
 * revisions: read back and shaped as the admin editor would save it, so a
 * partial save still records the whole item and any revision can be restored.
 * For a block edit, pass the block's item as `target` and the block's id as
 * `blockId`; the block must be on that item. Never throws.
 */
export async function recordRevision(
  target: RevisionTarget,
  user: SaveUser | null,
  blockId?: string
): Promise<void> {
  const { kind, slug, id } = target;
  if (kind === 'block') return;
  const keep = revisionsKeep(kind, definitionOf(kind, slug)?.options?.revisions);
  if (keep === null) return;
  try {
    const stored = await loadStoredItem(kind, slug, id, target.locale, user);
    if (!stored) return;
    if (blockId) {
      const blocks = (stored.data.blocks ?? []) as { id: string }[];
      if (kind !== 'collection' || !blocks.some((block) => block.id === blockId)) return;
    }
    const { entityId, data } = stored;
    await RevisionsService.create({
      entityType: `${kind}:${slug}`,
      entityId,
      data,
      userId: user?.id ?? null,
      tokenId: user?.tokenId ?? null,
      keep
    });
  } catch (error) {
    log.error('Failed to create revision', { kind, slug, id }, error as Error);
  }
}

/** A saved item's row as the editor and hooks see it: the main row with its translation merged in. */
export async function savedRow({
  kind,
  slug,
  itemId,
  entityId
}: Pick<SavedEntity, 'kind' | 'slug' | 'itemId' | 'entityId'>) {
  const main = tables[mainTable(kind, slug)];
  const [mainRow] = await db.select().from(main).where(eq(main.id, itemId)).limit(1);
  if (entityId === itemId) return mainRow;
  const locales = tables[localesTable(kind, slug)];
  const [localeRow] = await db.select().from(locales).where(eq(locales.id, entityId)).limit(1);
  return localeRow ? { ...mainRow, ...localeRow, id: itemId, _localeId: entityId } : mainRow;
}

export const { saveEntity, saveMany } = createSaveModule({
  db,
  schema: tables,
  definitions: fieldConfigurations as never,
  relations: forwardRelations as never,
  defaultLocale: () => getContentSettings().defaultLocale,
  afterSave,
  beforeSave: watchMovedPaths
});
