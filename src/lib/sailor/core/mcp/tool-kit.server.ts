// What the MCP tools share: reading their arguments, checking access, and
// the published guard. Tools run as the token's user: `can()` applies both
// the user's role and the token's scopes.

import { getRequestEvent } from '$app/server';
import { can } from '../security.server';
import { definitionOf, fieldsOf } from '../content/definitions';
import { and, eq } from 'drizzle-orm';
import { db } from '../db/index.server';
import { liveOnly } from '../db/soft-delete';
import { contentOf, resolveItem } from '../content/rows.server';
import type { SaveResult } from '../content/save';
import { ToolError } from './protocol';

export type ContentKind = 'collection' | 'global';

export const KIND_ENUM = { type: 'string', enum: ['collection', 'global'] };
export const STATUS_ENUM = {
  type: 'string',
  enum: ['draft', 'published', 'private', 'archived', 'all']
};

export function stringArg(args: Record<string, unknown>, name: string): string | undefined {
  const value = args[name];
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string') throw new ToolError(`${name} must be a string.`);
  return value;
}

export function requiredString(args: Record<string, unknown>, name: string): string {
  const value = stringArg(args, name);
  if (!value) throw new ToolError(`${name} is required.`);
  return value;
}

export function intArg(args: Record<string, unknown>, name: string, fallback: number, max: number) {
  const value = args[name] === undefined ? fallback : Number(args[name]);
  if (!Number.isInteger(value) || value < 0) {
    throw new ToolError(`${name} must be a whole number.`);
  }
  return Math.min(value, max);
}

/** A list of ids, deduplicated: at least one, at most `max`. */
export function idsArg(args: Record<string, unknown>, max = 100): string[] {
  const value = args.ids;
  if (!Array.isArray(value) || value.length === 0) {
    throw new ToolError('ids must list at least one id.');
  }
  if (value.length > max) throw new ToolError(`ids takes at most ${max} ids at a time.`);
  return [...new Set(value.map(String))];
}

/** The schema of an `ids` argument read by `idsArg`. */
export const IDS_PROPERTY = {
  type: 'array',
  items: { type: 'string' },
  minItems: 1,
  maxItems: 100
};

export function objectArg(args: Record<string, unknown>, name: string): Record<string, unknown> {
  const value = args[name];
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ToolError(`${name} must be an object of field values.`);
  }
  return value as Record<string, unknown>;
}

/** The kind and slug a tool names, checked against the templates. */
export function contentType(args: Record<string, unknown>): { kind: ContentKind; slug: string } {
  const kind = requiredString(args, 'kind');
  const slug = requiredString(args, 'slug');
  if (kind !== 'collection' && kind !== 'global') {
    throw new ToolError('kind must be "collection" or "global".');
  }
  if (!definitionOf(kind, slug)) {
    throw new ToolError(`There is no ${kind} "${slug}". Call list_types to see them.`);
  }
  return { kind, slug };
}

/** Whether `slug` is a global with a single item, read and written without an id. */
export function isFlat(kind: ContentKind, slug: string): boolean {
  return kind === 'global' && definitionOf(kind, slug)?.dataType === 'flat';
}

/** Whether items of this type have a status (flat globals and some lists don't). */
export function hasStatus(kind: ContentKind, slug: string): boolean {
  return 'status' in fieldsOf(kind, slug);
}

/** Refuse when there is no live item `id`, in any language. */
export async function requireItem(kind: ContentKind, slug: string, id: string): Promise<void> {
  const main = contentOf(kind, slug)?.main;
  const [row] = main
    ? await db
        .select({ id: main.id })
        .from(main)
        .where(and(eq(main.id, id), liveOnly(main)))
        .limit(1)
    : [];
  if (!row) throw new ToolError(`There is no ${slug} item "${id}".`);
}

/** The token's user, carrying the token id so revisions record where a change came from. */
export function currentUser() {
  const { user, token } = getRequestEvent().locals;
  return user ? { ...user, tokenId: token?.id ?? null } : null;
}

/**
 * Whether the caller may publish: change an item's status, or edit an item
 * that is published. The role must allow updating content, and a token must
 * carry the `content:publish` scope.
 */
export function mayPublish(): boolean {
  const token = getRequestEvent().locals.token;
  return can('update', 'content') && (!token || token.scopes.includes('content:publish'));
}

/**
 * Refuse a change that publishing rights are needed for, unless the caller
 * has them: editing an item whose translation in `locale` is published, or
 * changing its status. Returns the current status (null for a new item or
 * translation).
 */
export async function guardPublished(
  kind: ContentKind,
  slug: string,
  id: string,
  locale: string | null,
  nextStatus: unknown
): Promise<string | null> {
  if (!hasStatus(kind, slug)) return null;
  const current = await resolveItem(kind, slug, { id }, { locale, missing: 'strict' });
  const status = (current?.row.status as string | undefined) ?? null;
  if (mayPublish()) return status;
  if (status === 'published') {
    throw new ToolError(
      'This item is published, and changing published content needs the content:publish scope. Ask the user to make the change, or to create a token with that scope.'
    );
  }
  if (nextStatus !== undefined && nextStatus !== (status ?? 'draft')) {
    throw new ToolError("Changing an item's status needs the content:publish scope.");
  }
  return status;
}

/** A save's result, or a ToolError with the save's reason. */
export function saved(result: SaveResult): { itemId: string; entityId: string; updatedAt: Date } {
  if (!result.success) {
    if (result.conflict) {
      const { at, byName } = result.conflict;
      throw new ToolError(
        `${byName ?? 'Someone'} saved this item at ${at.toISOString()}, after the updatedAt you sent. Get the item again and redo the change on top of theirs.`
      );
    }
    throw new ToolError(result.field ? `${result.field}: ${result.error}` : result.error);
  }
  return result;
}
