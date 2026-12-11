// The home page as the admin sets it, stored by item id so renaming its slug can't
// break it, ahead of the static `content.home` declaration in templates/settings.ts.

import { SystemSettingsService } from '../services/settings.server';
import { getHomeConfig } from './home';
import { scopesOf, watchPaths } from '../redirects/moved-paths.server';

const KEY = 'content.home_item';

/** Which item is the home page: by id when set in the admin, by slug when declared. */
export type HomeTarget =
  | { collectionSlug: string; itemId: string; itemSlug?: undefined }
  | { collectionSlug: string; itemSlug: string; itemId?: undefined };

/** The home page set in the admin, else the one declared in templates/settings.ts. */
export async function resolveHomeTarget(): Promise<HomeTarget | null> {
  const chosen = await SystemSettingsService.getSettingJSON<{
    collectionSlug?: string;
    itemId?: string;
  }>(KEY).catch(() => null);
  if (chosen?.collectionSlug && chosen.itemId) {
    return { collectionSlug: chosen.collectionSlug, itemId: chosen.itemId };
  }
  return getHomeConfig();
}

/**
 * Make an item the home page, or with `null` go back to the declared one.
 * The new home page's old URL redirects to `/`, and the previous one moves
 * back to its own URL.
 */
export async function saveHomeItem(
  target: { collectionSlug: string; itemId: string } | null,
  userId: string | null = null
) {
  const previous = await resolveHomeTarget();
  const collections = new Set(
    [previous?.collectionSlug, target?.collectionSlug, getHomeConfig()?.collectionSlug].filter(
      (slug): slug is string => !!slug
    )
  );
  const redirectMoved = await watchPaths(
    [...collections].flatMap((slug) => scopesOf('collection', slug)),
    userId
  );
  await SystemSettingsService.setSetting(
    KEY,
    target ? JSON.stringify(target) : '',
    'content',
    'The item shown at the site root, set from the admin'
  );
  await redirectMoved();
}
