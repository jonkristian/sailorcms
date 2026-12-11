// Where a collection item lives on the site: its collection's `basePath`, the
// slugs of its parents, then its own slug. The home page is at `/`. Paths
// carry no language prefix; add it with `buildLocalePath`. Used for an
// item's `.url`, the sitemap, the admin's preview link and redirects.

import { and } from 'drizzle-orm';
import { definitionOf } from './definitions';
import { listSource, resolveItem } from './rows.server';
import { resolveHomeTarget } from '../settings/home.server';

/** Deeper than any real tree; stops a parent loop in bad data. */
const MAX_DEPTH = 32;

/** The collection's `basePath`, as `/x/`, defaulting to `/<collection>/`. */
export function basePathOf(collectionSlug: string): string {
  const options = definitionOf('collection', collectionSlug)?.options as
    { basePath?: string } | undefined;
  const base = options?.basePath ?? `/${collectionSlug}/`;
  const trimmed = base.replace(/^\/+|\/+$/g, '');
  return trimmed ? `/${trimmed}/` : '/';
}

function joinPath(collectionSlug: string, slugs: string[]): string {
  return basePathOf(collectionSlug) + slugs.map((s) => s.replace(/^\/+|\/+$/g, '')).join('/');
}

/** The id of the home page when it is in this collection. */
async function homeItemId(collectionSlug: string): Promise<string | null> {
  const target = await resolveHomeTarget();
  if (!target || target.collectionSlug !== collectionSlug) return null;
  if (target.itemId) return target.itemId;
  const home = await resolveItem(
    'collection',
    collectionSlug,
    { slug: target.itemSlug },
    { missing: 'strict', status: 'all' }
  );
  return home?.itemId ?? null;
}

export interface PathStep {
  id: string;
  title: string | null;
  path: string;
}

/**
 * An item's path and its parents, root first, in `locale` (falling back to
 * the default language like the item's reads do). Null when the item is gone.
 */
export async function itemPathChain(
  collectionSlug: string,
  itemId: string,
  locale?: string | null
): Promise<{ path: string; parents: PathStep[] } | null> {
  const rows: { id: string; slug: string; title: string | null }[] = [];
  const seen = new Set<string>();
  let id: string | null = itemId;
  while (id && !seen.has(id) && rows.length < MAX_DEPTH) {
    seen.add(id);
    const item = await resolveItem(
      'collection',
      collectionSlug,
      { id },
      { locale, missing: 'fallback', status: 'all' }
    );
    if (!item) break;
    const row = item.row as { slug?: string | null; title?: string | null; parent_id?: unknown };
    rows.unshift({ id, slug: row.slug ?? '', title: row.title ?? null });
    id = typeof row.parent_id === 'string' && row.parent_id ? row.parent_id : null;
  }
  if (rows.length === 0 || rows[rows.length - 1].id !== itemId) return null;

  const home = await homeItemId(collectionSlug);
  const steps = rows.map((row, i) => ({
    id: row.id,
    title: row.title,
    path:
      row.id === home
        ? '/'
        : joinPath(
            collectionSlug,
            rows.slice(0, i + 1).map((r) => r.slug)
          )
  }));
  return { path: steps[steps.length - 1].path, parents: steps.slice(0, -1) };
}

/** An item's path, or null when the item is gone. */
export async function itemPath(
  collectionSlug: string,
  itemId: string,
  locale?: string | null
): Promise<string | null> {
  return (await itemPathChain(collectionSlug, itemId, locale))?.path ?? null;
}

export interface ListedPath {
  path: string;
  title: string | null;
  /** Whether the item is public at this path: published in this language, not shown through a fallback. */
  published: boolean;
}

/**
 * The paths of every live item in a collection, by id, in `locale`: one
 * query for the whole tree, for the sitemap and for finding which URLs a
 * save moved.
 */
export async function collectionPaths(
  collectionSlug: string,
  locale?: string | null
): Promise<Map<string, ListedPath>> {
  const source = listSource('collection', collectionSlug, { locale, missing: 'fallback' });
  const paths = new Map<string, ListedPath>();
  if (!source) return paths;
  const parentColumn = source.column('parent_id');
  const statusColumn = source.column('status');
  const titleColumn = source.column('title');
  const rows: {
    id: string;
    slug: string | null;
    parentId?: string | null;
    status?: string | null;
    title?: string | null;
    isFallback: number | boolean;
  }[] = await source
    .from({
      id: source.main.id,
      slug: source.column('slug'),
      isFallback: source.isFallback,
      ...(parentColumn ? { parentId: parentColumn } : {}),
      ...(statusColumn ? { status: statusColumn } : {}),
      ...(titleColumn ? { title: titleColumn } : {})
    })
    .where(and(...source.where));
  const byId = new Map(rows.map((row) => [row.id, row]));

  const slugsOf = (id: string): string[] => {
    const slugs: string[] = [];
    const seen = new Set<string>();
    let row = byId.get(id);
    while (row && !seen.has(row.id) && slugs.length < MAX_DEPTH) {
      seen.add(row.id);
      slugs.unshift(row.slug ?? '');
      row = row.parentId ? byId.get(row.parentId) : undefined;
    }
    return slugs;
  };

  const home = await homeItemId(collectionSlug);
  for (const row of rows) {
    paths.set(row.id, {
      path: row.id === home ? '/' : joinPath(collectionSlug, slugsOf(row.id)),
      title: row.title ?? null,
      published: !Number(row.isFallback) && (statusColumn ? row.status === 'published' : true)
    });
  }
  return paths;
}
