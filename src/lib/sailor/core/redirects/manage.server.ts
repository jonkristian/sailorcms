// Managing redirects and broken links from the admin: list, add, change and
// remove redirects; review the broken links visitors hit, with a suggestion
// for where each should go, and turn them into redirects.

import { isAdminPath } from '../utils/admin-path';
import { and, count, desc, eq, inArray, isNotNull, isNull, like, or, type SQL } from 'drizzle-orm';
import { db } from '../db/index.server';
import * as schema from '$sailor/generated/schema';
import { itemPaths } from '../content/item-path.server';
import { buildLocalePath } from '../settings/i18n';
import { allScopes } from './moved-paths.server';
import { invalidateRedirects, type RedirectSource } from './redirects.server';
import { isExternal, normalizePath } from './paths';
import {
  prepareCandidates,
  suggest,
  type Candidate,
  type Confidence,
  type Moved,
  type Suggestion
} from './suggest';

const { redirects, brokenLinks } = schema;

export const STATUS_CODES = [301, 302, 307, 308] as const;

export interface Page {
  limit: number;
  offset: number;
  search?: string;
}

export interface RedirectRow {
  id: string;
  from: string;
  to: string;
  status: number;
  active: boolean;
  source: RedirectSource;
  hits: number;
  lastHitAt: Date | null;
  createdAt: Date;
}

/** A page of redirects, newest first. */
export async function listRedirects({ limit, offset, search }: Page) {
  const where = search
    ? or(like(redirects.from_path, `%${search}%`), like(redirects.to_path, `%${search}%`))
    : undefined;
  const [totals, rows] = await Promise.all([
    db.select({ total: count() }).from(redirects).where(where),
    db
      .select({
        id: redirects.id,
        from: redirects.from_path,
        to: redirects.to_path,
        status: redirects.status_code,
        active: redirects.is_active,
        source: redirects.source,
        hits: redirects.hit_count,
        lastHitAt: redirects.last_hit_at,
        createdAt: redirects.created_at
      })
      .from(redirects)
      .where(where)
      .orderBy(desc(redirects.created_at))
      .limit(limit)
      .offset(offset)
  ]);
  return { items: rows as RedirectRow[], total: Number(totals[0]?.total ?? 0) };
}

export interface RedirectInput {
  id?: string;
  from: string;
  to: string;
  status: number;
  active: boolean;
}

/** Why a redirect can't be saved; the admin names each. */
export type RedirectProblem = 'from_invalid' | 'to_invalid' | 'same' | 'exists' | 'loop';

/** The target as stored: a full http(s) URL, or a path on this site. */
function cleanTarget(to: string): string | null {
  const value = to.trim();
  if (!value) return null;
  if (isExternal(value)) {
    try {
      const url = new URL(value);
      return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
    } catch {
      return null;
    }
  }
  const path = normalizePath(value);
  if (!path) return null;
  const rest = value.match(/[?#].*$/)?.[0] ?? '';
  return path + rest;
}

/**
 * Add a redirect or change one. A target that redirects on is followed, so
 * redirects never chain; redirects that ended at this one's source now go
 * straight to its target; and the source leaves the broken links.
 */
export async function saveRedirect(
  input: RedirectInput,
  userId: string | null
): Promise<{ ok: true } | { problem: RedirectProblem }> {
  const from = normalizePath(input.from);
  if (!from || isAdminPath(from)) return { problem: 'from_invalid' };
  let to = cleanTarget(input.to);
  if (!to) return { problem: 'to_invalid' };
  const status = (STATUS_CODES as readonly number[]).includes(Number(input.status))
    ? Number(input.status)
    : 301;

  if (!isExternal(to)) {
    const target = normalizePath(to) ?? to;
    if (target === from) return { problem: 'same' };
    const [onward] = await db
      .select({ to: redirects.to_path })
      .from(redirects)
      .where(and(eq(redirects.from_path, target), eq(redirects.is_active, true)))
      .limit(1);
    if (onward) {
      if (normalizePath(onward.to) === from) return { problem: 'loop' };
      to = onward.to as string;
    }
  }

  const [taken] = await db
    .select({ id: redirects.id })
    .from(redirects)
    .where(eq(redirects.from_path, from))
    .limit(1);
  if (taken && taken.id !== input.id) return { problem: 'exists' };

  const now = new Date();
  const values = { from_path: from, to_path: to, status_code: status, is_active: input.active };
  if (input.id) {
    await db
      .update(redirects)
      .set({ ...values, updated_at: now })
      .where(eq(redirects.id, input.id));
  } else {
    await db.insert(redirects).values({
      ...values,
      source: 'manual',
      created_by: userId,
      created_at: now,
      updated_at: now
    });
  }
  await db
    .update(redirects)
    .set({ to_path: to, updated_at: now })
    .where(eq(redirects.to_path, from));
  await db.delete(brokenLinks).where(eq(brokenLinks.path, from));
  invalidateRedirects();
  return { ok: true };
}

export async function deleteRedirects(ids: string[]): Promise<number> {
  if (ids.length === 0) return 0;
  const removed = await db
    .delete(redirects)
    .where(inArray(redirects.id, ids))
    .returning({ id: redirects.id });
  invalidateRedirects();
  return removed.length;
}

export interface BrokenLinkRow {
  id: string;
  path: string;
  hits: number;
  referrer: string | null;
  ignored: boolean;
  firstSeenAt: Date;
  lastSeenAt: Date;
  suggestion: Suggestion | null;
}

export type SuggestionFilter = Confidence | 'none';

/** Open broken links (or the ignored ones), most hit first. */
export async function listBrokenLinks(
  options: Page & { ignored?: boolean; suggestion?: SuggestionFilter }
) {
  await fillSuggestions();
  const where: SQL[] = [eq(brokenLinks.ignored, options.ignored === true)];
  if (options.search) where.push(like(brokenLinks.path, `%${options.search}%`));
  if (options.suggestion === 'none') where.push(isNull(brokenLinks.suggestion));
  else if (options.suggestion) {
    where.push(like(brokenLinks.suggestion, `%"confidence":"${options.suggestion}"%`));
  }
  const [totals, rows] = await Promise.all([
    db
      .select({ total: count() })
      .from(brokenLinks)
      .where(and(...where)),
    db
      .select()
      .from(brokenLinks)
      .where(and(...where))
      .orderBy(desc(brokenLinks.hit_count), desc(brokenLinks.last_seen_at))
      .limit(options.limit)
      .offset(options.offset)
  ]);
  return {
    items: rows.map((row: Record<string, unknown>): BrokenLinkRow => ({
      id: row.id as string,
      path: row.path as string,
      hits: row.hit_count as number,
      referrer: (row.referrer as string | null) ?? null,
      ignored: row.ignored as boolean,
      firstSeenAt: row.first_seen_at as Date,
      lastSeenAt: row.last_seen_at as Date,
      suggestion: parseSuggestion(row.suggestion)
    })),
    total: Number(totals[0]?.total ?? 0)
  };
}

function parseSuggestion(value: unknown): Suggestion | null {
  if (typeof value !== 'string' || !value) return null;
  try {
    return JSON.parse(value) as Suggestion;
  } catch {
    return null;
  }
}

/** Broken links waiting for a look: open, not ignored. */
export async function countOpenBrokenLinks(): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(brokenLinks)
    .where(eq(brokenLinks.ignored, false));
  return Number(row?.total ?? 0);
}

export async function setBrokenLinksIgnored(ids: string[], ignored: boolean): Promise<void> {
  if (ids.length === 0) return;
  await db.update(brokenLinks).set({ ignored }).where(inArray(brokenLinks.id, ids));
}

export async function deleteBrokenLinks(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await db.delete(brokenLinks).where(inArray(brokenLinks.id, ids));
}

/** Forget every suggestion, so they're worked out again against the site as it is now. */
export async function clearSuggestions(): Promise<void> {
  await db
    .update(brokenLinks)
    .set({ suggestion: null, suggested_at: null })
    .where(isNotNull(brokenLinks.suggested_at));
}

/** Every published item's URL, in every language, as places a broken path may belong. */
async function liveCandidates(): Promise<Candidate[]> {
  const candidates: Candidate[] = [];
  for (const { kind, slug, locale } of allScopes()) {
    for (const listed of (await itemPaths(kind, slug, locale)).values()) {
      if (!listed.published) continue;
      candidates.push({
        path: locale ? buildLocalePath(listed.path, locale) : listed.path,
        title: listed.title
      });
    }
  }
  return candidates;
}

/** Where gone paths went: broken links' suggestions, then active redirects. */
async function movedPaths(live: Candidate[]): Promise<Moved> {
  const titles = new Map(live.map((candidate) => [candidate.path, candidate.title]));
  const moved: Moved = new Map();
  const suggested: { path: string; suggestion: string | null }[] = await db
    .select({ path: brokenLinks.path, suggestion: brokenLinks.suggestion })
    .from(brokenLinks)
    .where(isNotNull(brokenLinks.suggestion));
  for (const row of suggested) {
    const suggestion = parseSuggestion(row.suggestion);
    if (suggestion) moved.set(row.path, { to: suggestion.to, title: suggestion.title });
  }
  const active: { from: string; to: string }[] = await db
    .select({ from: redirects.from_path, to: redirects.to_path })
    .from(redirects)
    .where(eq(redirects.is_active, true));
  for (const row of active) {
    if (!isExternal(row.to)) moved.set(row.from, { to: row.to, title: titles.get(row.to) ?? null });
  }
  return moved;
}

/**
 * Work out a suggestion for each broken link that has none yet. Parents go
 * first, so a child whose parent got a suggestion can follow it.
 */
async function fillSuggestions(): Promise<void> {
  const pending: { id: string; path: string }[] = await db
    .select({ id: brokenLinks.id, path: brokenLinks.path })
    .from(brokenLinks)
    .where(isNull(brokenLinks.suggested_at));
  if (pending.length === 0) return;
  const live = await liveCandidates();
  const candidates = prepareCandidates(live, await movedPaths(live));
  const depth = (path: string) => path.split('/').length;
  pending.sort((a, b) => depth(a.path) - depth(b.path));
  const now = new Date();
  for (const link of pending) {
    const suggestion = suggest(link.path, candidates);
    if (suggestion) candidates.moved.set(link.path, suggestion);
    await db
      .update(brokenLinks)
      .set({ suggestion: suggestion ? JSON.stringify(suggestion) : null, suggested_at: now })
      .where(eq(brokenLinks.id, link.id));
  }
}

/**
 * Redirect broken links to their suggestions. Links without one are left.
 * Returns how many were redirected.
 */
export async function redirectToSuggestions(ids: string[], userId: string | null): Promise<number> {
  if (ids.length === 0) return 0;
  const rows: { path: string; suggestion: string | null }[] = await db
    .select({ path: brokenLinks.path, suggestion: brokenLinks.suggestion })
    .from(brokenLinks)
    .where(inArray(brokenLinks.id, ids));
  let done = 0;
  for (const row of rows) {
    const suggestion = parseSuggestion(row.suggestion);
    if (!suggestion) continue;
    const result = await saveRedirect(
      { from: row.path, to: suggestion.to, status: 301, active: true },
      userId
    );
    if ('ok' in result) done++;
  }
  return done;
}
