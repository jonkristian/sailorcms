import { getRequestEvent } from '$app/server';
import { and, eq } from 'drizzle-orm';
import * as schema from '$sailor/generated/schema';
import { fieldConfigurations } from '$sailor/generated/fields';
import { getContentSettings } from 'sailorcms/core/settings/i18n';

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
  const { locals } = getRequestEvent();
  return await locals.security.hasPermission('read', 'content');
}

/**
 * Resolve a target to the tables its rows live in.
 *
 * For localized entities the title, status, sort and updated time live on `_locales` (and
 * the main table's copies may have been dropped by `doctor --fix`), so rows are read
 * through a join at the default locale.
 */
export function resolveTarget(target: RelationTarget) {
  const isGlobal = !!target?.targetGlobal;
  const slug = target?.targetGlobal || target?.targetCollection;
  if (!slug || !SLUG_PATTERN.test(slug)) return null;

  const prefix = isGlobal ? 'global' : 'collection';
  const mainTable = (schema as any)[`${prefix}_${slug}`];
  if (!mainTable) return null;

  const configKey = isGlobal ? 'globals' : 'collections';
  const isLocalized = (fieldConfigurations as any)[configKey]?.[slug]?.localized === true;
  const localesTable = isLocalized ? (schema as any)[`${prefix}_${slug}_locales`] : null;
  const defaultLocale = isLocalized ? getContentSettings().defaultLocale : null;
  const usesLocales = Boolean(isLocalized && localesTable && defaultLocale);
  const fields = usesLocales ? localesTable : mainTable;

  return {
    slug,
    mainTable,
    localesTable,
    usesLocales,
    titleColumn: fields.title,
    sortColumn: fields.sort,
    statusColumn: fields.status,
    updatedColumn: fields.updated_at ?? mainTable.updated_at ?? mainTable.created_at,
    joinCondition: usesLocales
      ? and(eq(localesTable[`${slug}_id`], mainTable.id), eq(localesTable.locale, defaultLocale))
      : null
  };
}
