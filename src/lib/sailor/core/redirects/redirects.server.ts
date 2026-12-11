// Redirects and broken links at request time: find the redirect for a path,
// count its use, and log site paths that answered 404 with nowhere to go.
// Also how a moved URL is recorded, for saves and imports.

import { count, eq, sql } from 'drizzle-orm';
import { db } from '../db/index.server';
import * as schema from '$sailor/generated/schema';
import { log } from '../utils/logger';
import { isNoise, normalizePath } from './paths';

const { redirects, brokenLinks } = schema;

export interface ActiveRedirect {
  id: string;
  to: string;
  status: number;
}

/** How long the active redirects are kept in memory before they're read again. */
const CACHE_MS = 60_000;
/** Broken links stop growing at this many paths, so bots can't fill the table. */
const MAX_BROKEN_LINKS = 10_000;

let cache: { byPath: Map<string, ActiveRedirect>; expires: number } | null = null;

/** Drop the cached redirects after a change, so the next request reads them again. */
export function invalidateRedirects(): void {
  cache = null;
}

async function activeRedirects(): Promise<Map<string, ActiveRedirect>> {
  if (cache && cache.expires > Date.now()) return cache.byPath;
  const rows: { id: string; from: string; to: string; status: number }[] = await db
    .select({
      id: redirects.id,
      from: redirects.from_path,
      to: redirects.to_path,
      status: redirects.status_code
    })
    .from(redirects)
    .where(eq(redirects.is_active, true));
  const byPath = new Map(rows.map(({ from, ...redirect }) => [from, redirect]));
  cache = { byPath, expires: Date.now() + CACHE_MS };
  return byPath;
}

/** The active redirect from `path`, if there is one. */
export async function findRedirect(path: string): Promise<ActiveRedirect | null> {
  const normalized = normalizePath(path);
  if (!normalized) return null;
  return (await activeRedirects()).get(normalized) ?? null;
}

/** Count a redirect's use. Doesn't wait or throw: a lost count is better than a slow redirect. */
export function countRedirectHit(id: string): void {
  db.update(redirects)
    .set({ hit_count: sql`${redirects.hit_count} + 1`, last_hit_at: new Date() })
    .where(eq(redirects.id, id))
    .catch((error: unknown) => log.warn('Could not count a redirect hit', { id, error }));
}

/** Log a path that answered 404. Doesn't wait or throw. */
export function recordBrokenLink(path: string, referrer: string | null): void {
  const normalized = normalizePath(path);
  if (!normalized || isNoise(normalized)) return;
  saveBrokenLink(normalized, referrer?.slice(0, 500) ?? null).catch((error: unknown) =>
    log.warn('Could not record a broken link', { path: normalized, error })
  );
}

async function saveBrokenLink(path: string, referrer: string | null): Promise<void> {
  const now = new Date();
  const seen = await db
    .update(brokenLinks)
    .set({
      hit_count: sql`${brokenLinks.hit_count} + 1`,
      last_seen_at: now,
      ...(referrer ? { referrer } : {})
    })
    .where(eq(brokenLinks.path, path))
    .returning({ id: brokenLinks.id });
  if (seen.length > 0) return;
  const [{ total }] = await db.select({ total: count() }).from(brokenLinks);
  if (Number(total) >= MAX_BROKEN_LINKS) return;
  await db
    .insert(brokenLinks)
    .values({ path, referrer, first_seen_at: now, last_seen_at: now })
    .onConflictDoNothing();
}

export type RedirectSource = 'manual' | 'auto' | 'import';

/**
 * Record that a site path moved from `from` to `to`, such as when an item's
 * slug changes:
 *
 * 1. Drops any redirect from `to`: it's a live URL now.
 * 2. Points redirects that ended at `from` straight at `to`, so they don't chain.
 * 3. Adds a 301 from `from` to `to`, or updates the one there is.
 */
export async function redirectMovedPath(
  fromPath: string,
  toPath: string,
  options: { source?: RedirectSource; userId?: string | null } = {}
): Promise<void> {
  const from = normalizePath(fromPath);
  const to = normalizePath(toPath);
  if (!from || !to || from === to) return;
  const now = new Date();
  await db.delete(redirects).where(eq(redirects.from_path, to));
  await db
    .update(redirects)
    .set({ to_path: to, updated_at: now })
    .where(eq(redirects.to_path, from));
  await db
    .insert(redirects)
    .values({
      from_path: from,
      to_path: to,
      status_code: 301,
      is_active: true,
      source: options.source ?? 'manual',
      created_by: options.userId ?? null,
      created_at: now,
      updated_at: now
    })
    .onConflictDoUpdate({
      target: redirects.from_path,
      set: { to_path: to, status_code: 301, is_active: true, updated_at: now }
    });
  await db.delete(brokenLinks).where(eq(brokenLinks.path, from));
  invalidateRedirects();
}

/** Drop the redirect from `path`, now that content lives there. */
export async function clearRedirectFrom(path: string): Promise<void> {
  const normalized = normalizePath(path);
  if (!normalized) return;
  const removed = await db
    .delete(redirects)
    .where(eq(redirects.from_path, normalized))
    .returning({ id: redirects.id });
  if (removed.length) invalidateRedirects();
}
