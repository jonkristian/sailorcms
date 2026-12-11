// Redirects for URLs a change moves. When a published item's slug or parent
// changes (a collection's, or a global's with a `basePath`), or another item
// becomes the home page, items get new URLs: every
// item's path is noted before the change and compared after it, and each old
// public URL is redirected to the new one. A path that is still live after
// the change is never redirected, and an item that goes live at a path takes
// it back from any redirect there.

import type { SaveInput, SavedEntity } from '../content/save';
import {
  basePathOf,
  itemPaths,
  urlOwners,
  type ListedPath,
  type PathKind
} from '../content/item-path.server';
import { definitionOf } from '../content/definitions';
import { buildLocalePath, getContentSettings } from '../settings/i18n';
import { log } from '../utils/logger';
import { clearRedirectFrom, redirectMovedPath } from './redirects.server';

/** Fields whose change can move an item's URL or make it public. */
const URL_FIELDS = ['slug', 'parent_id', 'status'];

/** A collection's or global's items in one language (null when not localized). */
export interface PathScope {
  kind: PathKind;
  slug: string;
  locale: string | null;
}

/** Every language the items' URLs exist in. */
export function scopesOf(kind: PathKind, slug: string): PathScope[] {
  const { locales = [] } = getContentSettings();
  const localized = definitionOf(kind, slug)?.localized === true;
  return localized && locales.length
    ? locales.map((locale) => ({ kind, slug, locale }))
    : [{ kind, slug, locale: null }];
}

/** Every scope with URLs. */
export function allScopes(): PathScope[] {
  return urlOwners().flatMap(({ kind, slug }) => scopesOf(kind, slug));
}

/**
 * Note the URLs in `scopes`; the returned step, run after the change,
 * redirects the ones that moved. Never throws.
 */
export async function watchPaths(
  scopes: PathScope[],
  userId: string | null
): Promise<() => Promise<void>> {
  const unique = [
    ...new Map(
      scopes.map((scope) => [`${scope.kind}\u0000${scope.slug}\u0000${scope.locale ?? ''}`, scope])
    ).values()
  ];
  try {
    const before = await Promise.all(
      unique.map(async (scope) => ({
        ...scope,
        paths: await itemPaths(scope.kind, scope.slug, scope.locale)
      }))
    );
    return () => redirectMoved(before, userId);
  } catch (error) {
    log.warn('Could not read paths before a change; moved URLs get no redirects', { error });
    return async () => {};
  }
}

async function redirectMoved(
  scopes: (PathScope & { paths: Map<string, ListedPath> })[],
  userId: string | null
) {
  try {
    for (const { kind, slug, locale, paths: before } of scopes) {
      const url = (path: string) => (locale ? buildLocalePath(path, locale) : path);
      const after = await itemPaths(kind, slug, locale);
      const live = new Set(
        [...after.values()].filter((now) => now.published).map((now) => url(now.path))
      );
      for (const [id, now] of after) {
        if (!now.published) continue;
        const was = before.get(id);
        const moved = !!was?.published && was.path !== now.path;
        if (moved && !live.has(url(was!.path))) {
          await redirectMovedPath(url(was!.path), url(now.path), { source: 'auto', userId });
        } else if (moved || !was?.published) {
          await clearRedirectFrom(url(now.path));
        }
      }
    }
  } catch (error) {
    log.error('Could not add redirects for moved URLs', {}, error as Error);
  }
}

/** The save module's `beforeSave`: watch the URLs a save may move. Imports add their own. */
export async function watchMovedPaths(
  inputs: SaveInput[]
): Promise<((saved: SavedEntity[]) => Promise<void>) | void> {
  const scopes: PathScope[] = [];
  for (const input of inputs) {
    const kind = input.kind;
    if (kind === 'block' || input.hooks === false || !basePathOf(kind, input.slug)) continue;
    if (input.id && !URL_FIELDS.some((field) => field in input.data)) continue;
    const localized = definitionOf(kind, input.slug)?.localized === true;
    const locale = localized ? input.locale || getContentSettings().defaultLocale || null : null;
    scopes.push({ kind, slug: input.slug, locale });
  }
  if (scopes.length === 0) return;
  const after = await watchPaths(scopes, inputs[0]?.user?.id ?? null);
  return async (saved) => {
    if (saved.length) await after();
  };
}
