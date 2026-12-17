// Home page resolver: the item set as home page in the admin, else the static
// `content.home` declaration, fetched as a real item. Server-only (hits the DB).
// Consumers wanting just the declaration should reach for `getHomeConfig()` from
// `sailorcms/utils/i18n` (client-safe).

import { resolveHomeTarget } from '../../core/settings/home.server';
import { definitionOf } from '../../core/content/definitions';
import { getCollections } from './collections';
import type { CollectionsOptions, CollectionsSingleResult } from './collections';
import type { CollectionTypes } from '$sailor/generated/types';

/**
 * Resolve the home page to a real row: the item set as home page in the admin, else
 * the `content.home` declaration. Returns `null` when neither is set, when the item
 * doesn't exist, or (for localized collections under `fallback: 'strict'`) when the
 * requested locale has no row.
 *
 * Pass `includeTranslations: true` on the home route's loader so
 * `<HreflangLinks>` and the language switcher get sibling translations
 * without an extra query.
 *
 * ```ts
 * // src/routes/(site)/+page.server.ts
 * export const load = async (event) => {
 *   const home = await getHomeItem({
 *     locale: event.locals.contentLocale,
 *     includeTranslations: true
 *   });
 *   if (!home) error(404, 'No home item configured');
 *   return { home };
 * };
 * ```
 */
export async function getHomeItem<T extends CollectionTypes = CollectionTypes>(
  options: Omit<CollectionsOptions, 'itemSlug' | 'itemId'> = {}
): Promise<CollectionsSingleResult<T>> {
  const target = await resolveHomeTarget();
  if (!target) return null;
  if (target.itemSlug === undefined) {
    return getCollections<T>(target.collectionSlug, { ...options, itemId: target.itemId });
  }
  if (!definitionOf('collection', target.collectionSlug)?.localized) {
    return getCollections<T>(target.collectionSlug, { ...options, itemSlug: target.itemSlug });
  }
  // The declared slug is the default language's; a translation may have its own
  const item = (await getCollections(target.collectionSlug, {
    itemSlug: target.itemSlug,
    status: options.status,
    user: options.user
  })) as { id?: string } | null;
  return item?.id
    ? getCollections<T>(target.collectionSlug, { ...options, itemId: item.id })
    : null;
}

/**
 * The home page as a collection and default-language slug, the way the sitemap matches
 * items. `null` when no home page is set or declared.
 */
export async function getHomeSlug(): Promise<{ collectionSlug: string; itemSlug: string } | null> {
  const target = await resolveHomeTarget();
  if (!target) return null;
  if (target.itemSlug) return { collectionSlug: target.collectionSlug, itemSlug: target.itemSlug };
  const item = (await getCollections(target.collectionSlug, { itemId: target.itemId })) as {
    slug?: string;
  } | null;
  return item?.slug ? { collectionSlug: target.collectionSlug, itemSlug: item.slug } : null;
}

/**
 * Event-aware sugar over `getHomeItem` — picks `locale` off
 * `event.locals.contentLocale`, `user` off `event.locals.user`, and stamps
 * the `'sailor:content-locale'` dependency tag so a locale switch
 * re-invalidates the load. Mirrors `getCollectionsFor`.
 *
 * ```ts
 * export const load = async (event) => {
 *   const home = await getHomeItemFor(event, { includeTranslations: true });
 *   if (!home) error(404);
 *   return { home };
 * };
 * ```
 */
export async function getHomeItemFor<T extends CollectionTypes = CollectionTypes>(
  event: { locals: App.Locals; depends?: (id: string) => void },
  options: Omit<CollectionsOptions, 'itemSlug' | 'itemId'> = {}
): Promise<CollectionsSingleResult<T>> {
  if (typeof event.depends === 'function') {
    try {
      event.depends('sailor:content-locale');
    } catch {
      // depends() may throw if called outside a load context — ignore.
    }
  }
  return getHomeItem<T>({
    ...options,
    locale: options.locale ?? event.locals.contentLocale,
    user: options.user ?? (event.locals.user as any) ?? null
  });
}
