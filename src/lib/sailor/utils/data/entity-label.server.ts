// Shared helper for "give me the editable title / updated_at / last_modified_by
// of a collection or global row" without rewriting the localized split each
// time. For non-localized entities the columns live on the main table; for
// localized ones the editable copies live on `_locales` and main's columns
// are vestigial (nullable post-additive-flip). Callers compose this into
// their own SELECT — the helper just returns the JOIN setup and column
// expressions so list pages, recovery views, dashboard activity feeds and
// future audit surfaces don't all re-derive the rule.
//
// Usage:
//
//   const join = entityLabelJoin('collection', slug);
//   let q = db.select({ id: table.id, title: join.title, updated_at: join.updated_at }).from(table);
//   if (join.localesTable && join.joinCondition) {
//     q = q.leftJoin(join.localesTable, join.joinCondition);
//   }
//   q = q.where(...).orderBy(desc(join.updated_at));
//
// The `title`, `updated_at`, `last_modified_by` and `status` properties are
// safe to drop into selects / orderBy in both modes: the default-locale
// translation's column when localized, the main column when not.

import { sql, type SQL } from 'drizzle-orm';
import { contentOf } from 'sailorcms/core/content/rows.server';
import { getContentSettings } from 'sailorcms/core/settings/i18n';

export type EntityKind = 'collection' | 'global';

export interface EntityLabelJoin {
  /** Main table reference, or `null` if the slug doesn't resolve. */
  table: any;
  /** True when the template declares `localized: true`. */
  isLocalized: boolean;
  /** `_locales` sibling table, or `null` for non-localized. */
  localesTable: any | null;
  /** Default content locale used for the JOIN, or `null` if not configured. */
  defaultLocale: string | null;
  /** FK column name on `_locales` pointing back to main (e.g. `posts_id`). */
  fkField: string;
  /**
   * JOIN condition for the localized sibling — pass to `.leftJoin(localesTable, joinCondition)`.
   * `null` when there's no sibling to join (non-localized, or default locale not set).
   */
  joinCondition: SQL | null;
  /** Title column expression: COALESCE'd when localized, plain otherwise. */
  title: SQL | any;
  /** updated_at expression with the same COALESCE treatment. */
  updated_at: SQL | any;
  /** last_modified_by expression with the same COALESCE treatment. */
  last_modified_by: SQL | any;
  /** status expression, the translation's when localized; NULL when there is none. */
  status: SQL | any;
}

export function entityLabelJoin(kind: EntityKind, slug: string): EntityLabelJoin {
  const source = contentOf(kind, slug);
  if (!source) {
    return {
      table: null,
      isLocalized: false,
      localesTable: null,
      defaultLocale: null,
      fkField: `${slug}_id`,
      joinCondition: null,
      title: sql<string | null>`NULL`,
      updated_at: sql<Date | null>`NULL`,
      last_modified_by: sql<string | null>`NULL`,
      status: sql<string | null>`NULL`
    };
  }
  const column = (name: string, fallback: SQL) => source.column(name) ?? fallback;
  return {
    table: source.main,
    isLocalized: source.localized,
    localesTable: source.localized ? source.content : null,
    defaultLocale: source.localized ? (getContentSettings().defaultLocale ?? null) : null,
    fkField: `${slug}_id`,
    joinCondition: source.on,
    title: column('title', sql<string | null>`NULL`),
    updated_at: column('updated_at', sql<Date | null>`NULL`),
    last_modified_by: column('last_modified_by', sql<string | null>`NULL`),
    status: column('status', sql<string | null>`NULL`)
  };
}
