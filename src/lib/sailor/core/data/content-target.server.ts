import { can } from 'sailorcms/core/security.server';
import { contentOf } from 'sailorcms/core/content/rows.server';

/**
 * A collection or global to read rows from, as a relation field names it. Taking the
 * relation rather than a slug keeps the "is this a global or a collection?" branch in one
 * place instead of in every picker.
 */
export type RelationTarget = { targetGlobal?: string; targetCollection?: string };

const SLUG_PATTERN = /^[a-zA-Z0-9_-]+$/;

/**
 * Reading arbitrary collection or global rows by slug needs the same `read`/`content`
 * permission the admin content routes use.
 */
export async function canReadContent(): Promise<boolean> {
  return can('read', 'content');
}

/** A target's kind and slug, or null when it names neither. */
export function targetKind(
  target: RelationTarget
): { kind: 'global' | 'collection'; slug: string } | null {
  const slug = target?.targetGlobal || target?.targetCollection;
  if (!slug || !SLUG_PATTERN.test(slug)) return null;
  return { kind: target.targetGlobal ? 'global' : 'collection', slug };
}

/**
 * Resolve a target to the tables its rows live in. For localized entities
 * the title, slug, status, sort and updated time live on the default-locale
 * translation, joined in via `joinCondition`.
 */
export function resolveTarget(target: RelationTarget) {
  const named = targetKind(target);
  if (!named) return null;
  const source = contentOf(named.kind, named.slug);
  if (!source) return null;
  return {
    slug: named.slug,
    mainTable: source.main,
    localesTable: source.localized ? source.content : null,
    usesLocales: source.localized,
    titleColumn: source.column('title'),
    slugColumn: source.column('slug'),
    sortColumn: source.column('sort'),
    statusColumn: source.column('status'),
    updatedColumn: source.column('updated_at') ?? source.main.updated_at ?? source.main.created_at,
    joinCondition: source.on
  };
}
