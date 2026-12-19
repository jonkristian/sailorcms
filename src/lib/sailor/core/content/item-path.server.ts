// Where an item lives on the site: its collection's or global's `basePath`,
// the slugs of its parents, then its own slug. The home page is at `/`.
// Collections default to `/<collection>/`; a global has URLs only when it
// sets a `basePath`. Paths carry no language prefix; add it with
// `buildLocalePath`. Used for an item's `.url`, the sitemap, the admin's
// preview link and redirects.

import { and } from 'drizzle-orm';
import { definitionOf, definitionSlugs } from './definitions';
import { listSource, resolveItem } from './rows.server';
import { resolveHomeTarget } from '../settings/home.server';
import { buildLocalePath } from '../settings/i18n';

/** Deeper than any real tree; stops a parent loop in bad data. */
const MAX_DEPTH = 32;

/** What has URLs: a collection, or a repeatable global with a `basePath`. */
export type PathKind = 'collection' | 'global';

/**
 * Where the items live, as `/x/`: the `basePath`, defaulting to
 * `/<collection>/` for a collection. Null for a global without one.
 */
export function basePathOf(kind: PathKind, slug: string): string | null {
  const definition = definitionOf(kind, slug) as
    { dataType?: string; options?: { basePath?: string } } | undefined;
  if (
    kind === 'global' &&
    (definition?.dataType !== 'repeatable' || !definition.options?.basePath)
  ) {
    return null;
  }
  const base = definition?.options?.basePath ?? `/${slug}/`;
  const trimmed = base.replace(/^\/+|\/+$/g, '');
  return trimmed ? `/${trimmed}/` : '/';
}

/** Every collection, and every global with a `basePath`: what has URLs. */
export function urlOwners(): { kind: PathKind; slug: string }[] {
  return (['collection', 'global'] as const).flatMap((kind) =>
    definitionSlugs(kind)
      .filter((slug) => basePathOf(kind, slug))
      .map((slug) => ({ kind, slug }))
  );
}

function joinPath(base: string, slugs: string[]): string {
  return base + slugs.map((s) => s.replace(/^\/+|\/+$/g, '')).join('/');
}

/** The id of the home page when it is among these items. */
async function homeItemId(kind: PathKind, collectionSlug: string): Promise<string | null> {
  if (kind !== 'collection') return null;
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
  kind: PathKind,
  slug: string,
  itemId: string,
  locale?: string | null
): Promise<{ path: string; parents: PathStep[] } | null> {
  const base = basePathOf(kind, slug);
  if (!base) return null;
  const rows: { id: string; slug: string; title: string | null }[] = [];
  const seen = new Set<string>();
  let id: string | null = itemId;
  while (id && !seen.has(id) && rows.length < MAX_DEPTH) {
    seen.add(id);
    const item = await resolveItem(
      kind,
      slug,
      { id },
      { locale, missing: 'fallback', status: 'all' }
    );
    if (!item) break;
    const row = item.row as { slug?: string | null; title?: string | null; parent_id?: unknown };
    rows.unshift({ id, slug: row.slug ?? '', title: row.title ?? null });
    id = typeof row.parent_id === 'string' && row.parent_id ? row.parent_id : null;
  }
  if (rows.length === 0 || rows[rows.length - 1].id !== itemId) return null;

  const home = await homeItemId(kind, slug);
  const steps = rows.map((row, i) => ({
    id: row.id,
    title: row.title,
    path:
      row.id === home
        ? '/'
        : joinPath(
            base,
            rows.slice(0, i + 1).map((r) => r.slug)
          )
  }));
  return { path: steps[steps.length - 1].path, parents: steps.slice(0, -1) };
}

/** An item's path, or null when the item is gone or has no URL. */
export async function itemPath(
  kind: PathKind,
  slug: string,
  itemId: string,
  locale?: string | null
): Promise<string | null> {
  return (await itemPathChain(kind, slug, itemId, locale))?.path ?? null;
}

export interface ListedPath {
  path: string;
  title: string | null;
  /** Whether the item is public at this path: published in this language, not shown through a fallback. */
  published: boolean;
}

/**
 * The paths of every live item, by id, in `locale`: one query for the whole
 * tree, for the sitemap and for finding which URLs a save moved. Empty when
 * the items have no URLs.
 */
export async function itemPaths(
  kind: PathKind,
  slug: string,
  locale?: string | null
): Promise<Map<string, ListedPath>> {
  const paths = new Map<string, ListedPath>();
  const base = basePathOf(kind, slug);
  if (!base) return paths;
  const source = listSource(kind, slug, { locale, missing: 'fallback' });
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

  const home = await homeItemId(kind, slug);
  for (const row of rows) {
    paths.set(row.id, {
      path: row.id === home ? '/' : joinPath(base, slugsOf(row.id)),
      title: row.title ?? null,
      published: !Number(row.isFallback) && (statusColumn ? row.status === 'published' : true)
    });
  }
  return paths;
}

/** Where a collection's (or URL'd global's) items live on the site, with the language prefix. */
export function sitePathOf(kind: PathKind, slug: string, locale?: string | null): string | null {
  const base = basePathOf(kind, slug);
  if (!base) return null;
  return locale ? buildLocalePath(base, locale) : base;
}

/**
 * Where the admin's preview button opens a saved item: its canonical URL
 * when one is set, else its own URL with the language prefix. Null for a
 * new item, one without a slug, or one without a URL.
 */
export async function previewHref(
  kind: PathKind,
  slug: string,
  item: { id?: unknown; slug?: unknown; locale?: unknown; canonical_url?: unknown },
  isNew: boolean
): Promise<string | null> {
  if (isNew || !item.slug || !basePathOf(kind, slug)) return null;
  const canonical = typeof item.canonical_url === 'string' ? item.canonical_url.trim() : '';
  if (canonical) return canonical;
  const locale = typeof item.locale === 'string' ? item.locale : null;
  const path = (await itemPath(kind, slug, String(item.id), locale)) ?? '/';
  return locale ? buildLocalePath(path, locale) : path;
}
