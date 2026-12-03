import { findUniqueSlug } from './unique-slug';
import { db } from 'sailorcms/core/db/index.server';

type SlugTable = { id: any; slug: any; [key: string]: any };
type Executor = { select: typeof db.select };

/**
 * Find a non-colliding slug on a table by appending -2, -3, etc.
 * Pass `tx` when calling inside a Drizzle transaction; otherwise the global db is used.
 * Pass `excludeId` to ignore a row matching that id (e.g. when updating an existing item).
 *
 * For localized collections, slug uniqueness is scoped to a locale (composite
 * `(slug, locale)` unique on `<slug>_locales`). Pass `locale` + `localeColumn`
 * (typically `'locale'`) so EN slug='about' and NB slug='about' can coexist
 * but a second EN row with slug='about' still gets bumped to 'about-2'.
 */
export async function ensureUniqueSlug({
  table,
  slug,
  excludeId,
  tx,
  locale,
  localeColumn
}: {
  table: SlugTable;
  slug: string;
  excludeId?: string | null;
  tx?: Executor;
  locale?: string;
  localeColumn?: string;
}): Promise<string> {
  return findUniqueSlug(tx ?? db, { table, slug, excludeId, locale, localeColumn });
}
