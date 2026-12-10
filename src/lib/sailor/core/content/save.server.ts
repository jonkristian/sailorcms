// The app's save module: the generated schema and definitions, with search,
// revisions and template hooks as the after-save steps.

import { eq } from 'drizzle-orm';
import { db } from '../db/index.server';
import * as schema from '$sailor/generated/schema';
import { fieldConfigurations } from '$sailor/generated/fields';
import { forwardRelations } from '$sailor/generated/relations';
import { collectionDefinitions } from '$sailor/templates/collections';
import { globalDefinitions } from '$sailor/templates/globals';
import { SearchIndexService } from '../services/search-index.server';
import { RevisionsService, resolveRevisionsKeep } from '../services/revisions.server';
import { runTemplateHook } from '../hooks/template-hooks';
import { getContentSettings } from '../settings/i18n';
import { log } from '../utils/logger';
import { createSaveModule, type SaveUser, type SavedEntity } from './save';
import { definitionOf } from './definitions';
import { localesTable, mainTable } from './storage';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const tables = schema as Record<string, any>;

const templates: Record<string, Record<string, { hooks?: unknown }>> = {
  collection: collectionDefinitions,
  global: globalDefinitions
};

async function afterSave(saved: SavedEntity): Promise<void> {
  const { kind, slug, itemId, entityId, locale, user } = saved;
  if (kind === 'block') return;

  await SearchIndexService.onSaveSafe(kind, slug, itemId, locale ?? undefined);

  if (saved.revision) await recordRevision(kind, slug, entityId, saved.data, user);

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

/**
 * Snapshot an item's values as a revision, when its template keeps them.
 * Revisions are per translation, keyed on the Owner. Never throws.
 */
export async function recordRevision(
  kind: 'collection' | 'global',
  slug: string,
  entityId: string,
  data: Record<string, unknown>,
  user: SaveUser | null
): Promise<void> {
  const keep = resolveRevisionsKeep(definitionOf(kind, slug)?.options?.revisions);
  if (keep === null) return;
  try {
    await RevisionsService.create({
      entityType: `${kind}:${slug}`,
      entityId,
      data,
      userId: user?.id ?? null,
      keep
    });
  } catch (error) {
    log.error('Failed to create revision', { kind, slug, entityId }, error as Error);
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
  afterSave
});
