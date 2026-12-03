import { and, eq } from 'drizzle-orm';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;

export interface UniqueSlugOptions {
  table: Loose;
  slug: string;
  /** A row allowed to hold the slug already, e.g. the one being updated. */
  excludeId?: string | null;
  /** Scope uniqueness to one locale, for `_locales` tables. */
  locale?: string | null;
  localeColumn?: string;
}

/**
 * The first of `slug`, `slug-2`, `slug-3`, … not taken on `table`. Pass the
 * transaction as `exec` when called inside one.
 */
export async function findUniqueSlug(exec: Loose, opts: UniqueSlugOptions): Promise<string> {
  const { table, slug, excludeId, locale, localeColumn } = opts;
  if (!slug || !table?.slug) return slug;

  const scoped = !!(locale && localeColumn && table[localeColumn]);
  let candidate = slug;
  for (let counter = 2; counter < 1000; counter++) {
    const where = scoped
      ? and(eq(table.slug, candidate), eq(table[localeColumn!], locale!))
      : eq(table.slug, candidate);
    const taken = await exec.select({ id: table.id }).from(table).where(where).limit(1);
    if (taken.length === 0 || (excludeId && taken[0].id === excludeId)) return candidate;
    candidate = `${slug}-${counter}`;
  }
  return candidate;
}
