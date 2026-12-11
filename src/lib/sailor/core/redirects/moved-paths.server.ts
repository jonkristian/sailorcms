// Redirects for URLs a save moves. When a published item's slug or parent
// changes, it and the pages under it get new URLs: every item's path is
// compared before and after the save, and each old public URL is redirected
// to the new one. An item that goes live at a path takes it back from any
// redirect there.

import type { SaveInput, SavedEntity } from '../content/save';
import { collectionPaths, type ListedPath } from '../content/item-path.server';
import { definitionOf } from '../content/definitions';
import { buildLocalePath, getContentSettings } from '../settings/i18n';
import { log } from '../utils/logger';
import { clearRedirectFrom, redirectMovedPath } from './redirects.server';

/** Fields whose change can move an item's URL or make it public. */
const URL_FIELDS = ['slug', 'parent_id', 'status'];

interface Scope {
  slug: string;
  locale: string | null;
  before: Map<string, ListedPath>;
}

/** The save module's `beforeSave`: snapshot the paths a save may move, and redirect them after. */
export async function watchMovedPaths(
  inputs: SaveInput[]
): Promise<((saved: SavedEntity[]) => Promise<void>) | void> {
  try {
    const scopes = new Map<string, Scope>();
    for (const input of inputs) {
      if (input.kind !== 'collection' || input.hooks === false) continue;
      if (input.id && !URL_FIELDS.some((field) => field in input.data)) continue;
      const localized = definitionOf('collection', input.slug)?.localized === true;
      const locale = localized ? input.locale || getContentSettings().defaultLocale || null : null;
      const key = `${input.slug}\u0000${locale ?? ''}`;
      if (!scopes.has(key)) {
        scopes.set(key, {
          slug: input.slug,
          locale,
          before: await collectionPaths(input.slug, locale)
        });
      }
    }
    if (scopes.size === 0) return;
    const userId = inputs[0]?.user?.id ?? null;
    return (saved) => redirectMoved([...scopes.values()], userId, saved);
  } catch (error) {
    log.warn('Could not read paths before a save; moved URLs get no redirects', { error });
  }
}

async function redirectMoved(scopes: Scope[], userId: string | null, saved: SavedEntity[]) {
  if (saved.length === 0) return;
  try {
    for (const { slug, locale, before } of scopes) {
      const url = (path: string) => (locale ? buildLocalePath(path, locale) : path);
      for (const [id, now] of await collectionPaths(slug, locale)) {
        if (!now.published) continue;
        const was = before.get(id);
        if (was?.published && was.path !== now.path) {
          await redirectMovedPath(url(was.path), url(now.path), { source: 'auto', userId });
        } else if (!was?.published) {
          await clearRedirectFrom(url(now.path));
        }
      }
    }
  } catch (error) {
    log.error('Could not add redirects for moved URLs', {}, error as Error);
  }
}
