// Globals "list" loader for the admin globals page.
//
// Dual-purpose, matching the existing route: returns a list of items for
// repeatable globals OR the singleton row for flat globals. Localized
// branching, array/file/tag enrichment, and locale-switcher inputs all live
// here so the route is a thin auth wrapper.

import { db } from '../../db/index.server';
import { eq, asc, desc, and, count } from 'drizzle-orm';
import * as schema from '$sailor/generated/schema';
import { fieldConfigurations } from '$sailor/generated/fields';
import { loadReverseRelationsForOwners } from '../../../utils/data/loaders/reverse-loader';
import { getContentSettings } from '../../settings/i18n';
import { log } from '../../utils/logger';
import type { Pagination } from '../../types';
import { fieldsOf } from '../../content/definitions';
import { loadChildren } from '../../content/children.server';
import { hydrate, listSource, resolveItem } from '../../content/rows.server';

export interface LoadGlobalsForListOptions {
  slug: string;
  page?: number;
  pageSize?: number;
  /** Locale for localized globals; defaults to `content.i18n.default`. */
  locale?: string;
}

export interface LoadGlobalsForListResult {
  global: {
    id: string;
    name: { singular: string; plural: string };
    slug: string;
    description: string | undefined;
    dataType: string;
    fields: Record<string, any>;
    options: Record<string, any>;
    created_at: Date;
    updated_at: Date;
  };
  items: any[];
  existingData: Record<string, any> | null;
  pagination: Pagination | null;
  // Localization
  localized: boolean;
  availableLocales: string[];
  currentLocale: string | null;
  translatedLocales: string[];
}

export async function loadGlobalsForList(
  opts: LoadGlobalsForListOptions
): Promise<LoadGlobalsForListResult> {
  const { slug, locale } = opts;

  const globalTypeRow = await db.query.globalTypes.findFirst({
    where: eq(schema.globalTypes.slug, slug)
  });

  if (!globalTypeRow) {
    const err = new Error('Global not found') as Error & { notFound?: boolean };
    err.notFound = true;
    throw err;
  }

  const globalDefinition = {
    id: globalTypeRow.id,
    name: {
      singular: globalTypeRow.name_singular,
      plural: globalTypeRow.name_plural
    },
    slug: globalTypeRow.slug,
    description: globalTypeRow.description ?? undefined,
    dataType: globalTypeRow.data_type,
    fields: fieldsOf('global', globalTypeRow.slug),
    options: globalTypeRow.options ? JSON.parse(globalTypeRow.options) : {},
    created_at: globalTypeRow.created_at,
    updated_at: globalTypeRow.updated_at
  };

  let items: any[] = [];
  let existingData: any = {};
  // The flat global's Owner: its translation (the default locale's when pre-filling)
  let flatOwner: string | null = null;
  let pagination: Pagination | null = null;

  const isFlat = globalDefinition.dataType === 'flat';

  // Localized detection + locale resolution
  const isLocalized = (fieldConfigurations as any).globals?.[slug]?.localized === true;
  const localesTable = isLocalized
    ? (schema[`global_${slug}_locales` as keyof typeof schema] as any)
    : null;
  const { locales: contentLocales, defaultLocale } = getContentSettings();
  if (isLocalized && (!contentLocales || contentLocales.length === 0 || !defaultLocale)) {
    throw new Error(
      `Global '${slug}' is marked \`localized: true\` but \`content.i18n.locales\` / \`content.i18n.default\` aren't configured in \`templates/settings.ts\`. Add e.g. \`content: { i18n: { locales: ['en', 'nb-NO'], default: 'en' } }\`.`
    );
  }
  const currentLocale: string | null = isLocalized ? locale || defaultLocale || null : null;
  const availableLocales = isLocalized ? (contentLocales as string[]) : [];

  // Nestable / inline repeatable views render the entire set (tree expansion
  // / inline editing) so they bypass pagination. Regular repeatable + relational
  // go through TableView and paginate.
  const usesTableView =
    !isFlat &&
    !(
      globalDefinition.dataType === 'repeatable' &&
      (globalDefinition.options?.nestable || globalDefinition.options?.inline)
    );

  const globalTable = schema[`global_${slug}` as keyof typeof schema];

  if (isFlat) {
    if (globalTable) {
      // A missing translation opens pre-filled from the default locale
      const resolved = await resolveItem(
        'global',
        slug,
        {},
        { locale: currentLocale, missing: 'prefill' }
      );
      flatOwner = resolved?.ownerId ?? null;
      const result: any[] = resolved ? [resolved.row] : [];

      if (result.length > 0) {
        existingData = result[0];
      } else {
        // Default values for new flat global
        const defaultItem: any = {
          id: slug,
          created_at: new Date(),
          updated_at: new Date()
        };

        for (const [fieldName, fieldDef] of Object.entries(globalDefinition.fields)) {
          const fieldConfig = fieldDef as any;
          if (fieldConfig.default !== undefined) {
            defaultItem[fieldName] = fieldConfig.default;
          } else if (fieldConfig.type === 'array') {
            defaultItem[fieldName] = [];
          }
        }

        if (isLocalized && currentLocale) {
          defaultItem.locale = currentLocale;
          defaultItem._localeId = null;
        }

        existingData = defaultItem;
      }
    }
  } else {
    // Repeatable: each item in the chosen language, or in the default
    // language when it has none yet (flagged `isFallback`)
    const source = listSource('global', slug, { locale: currentLocale, missing: 'fallback' });
    if (source) {
      try {
        const { main, column } = source;
        const where = and(...source.where);
        const listed = () =>
          source
            .from({ id: main.id, ownerId: source.ownerId, isFallback: source.isFallback })
            .where(where)
            .orderBy(asc(column('sort') ?? main.created_at), desc(main.created_at));

        let page: Array<{ id: string; ownerId: string; isFallback: unknown }>;
        if (usesTableView) {
          const pageNumber = Math.max(1, opts.page ?? 1);
          const pageSize = Math.max(1, Math.min(100, opts.pageSize ?? 20));
          const [countResult, result] = await Promise.all([
            source.from({ total: count() }).where(where),
            listed()
              .limit(pageSize)
              .offset((pageNumber - 1) * pageSize)
          ]);
          const totalItems = Number(countResult[0]?.total || 0);
          const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
          const validPage = Math.min(pageNumber, totalPages);
          page = result;
          pagination = {
            page: validPage,
            pageSize,
            totalItems,
            totalPages,
            hasNextPage: validPage < totalPages,
            hasPreviousPage: validPage > 1
          };
        } else {
          // Nestable / inline views render the whole set
          page = await listed();
        }
        items = await hydrate('global', slug, page, currentLocale);
      } catch (err) {
        log.warn(`Could not load items for ${slug}`, { slug, error: err });
        items = [];
      }
    } else {
      log.warn(`Global table for ${slug} not found in schema`, { slug });
      items = [];
    }
  }

  // Each item's child data, as the list's inline editors edit it: the flat
  // global's Owner is its translation (the default locale's when
  // pre-filling), a listed item's is the row it shows
  const owners = isFlat ? [existingData] : items;
  for (const owner of owners) {
    await loadChildren('global', slug, owner, {
      ownerId: isFlat ? (flatOwner ?? owner.id) : (owner._localeId ?? owner.id),
      mode: 'editor',
      fields: globalDefinition.fields,
      reverse: false,
      // A flat global's form labels its relations; listed items keep ids, since
      // the list builds its tree from `parent_id` and sends it back when rows move
      labels: isFlat
    });
  }
  // Bulk-loaded: one query per reverse field rather than one per row
  await loadReverseRelationsForOwners(owners, globalDefinition.fields ?? {}, 'all');

  // Locale switcher inputs.
  let translatedLocales: string[] = [];
  if (isLocalized && localesTable) {
    const fkField = `${slug}_id`;
    if (isFlat) {
      const rows = await db
        .select({ locale: localesTable.locale })
        .from(localesTable)
        .where(eq(localesTable[fkField], slug));
      translatedLocales = rows.map((r: any) => r.locale as string);
    } else {
      // A list has no single item to be missing a language, so nothing is marked
      translatedLocales = availableLocales;
    }
  }

  return {
    global: globalDefinition,
    items,
    existingData: isFlat ? existingData : null,
    pagination,
    localized: isLocalized,
    availableLocales,
    currentLocale,
    translatedLocales
  };
}
