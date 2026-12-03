// Global-item loader for the admin edit page.
//
// Mirror of `core/data/loaders/collection-item.server.ts` for globals. Handles
// flat (singleton) and repeatable globals, with localized routing internalized.
//
// Side effect: for flat globals with no main row yet, this loader CREATES the
// singleton with default values (preserving the existing convention — flat
// globals are implicitly auto-instantiated on first view). All other dataTypes
// stay read-only.
//
// Auth is the caller's responsibility.

import { db } from '../../db/index.server';
import * as schema from '$sailor/generated/schema';
import { fieldConfigurations } from '$sailor/generated/fields';
import { randomUUID } from 'crypto';
import { getCurrentTimestamp } from '../../utils/date';
import { getContentSettings } from '../../settings/i18n';
import { reidRows } from '../i18n-prefill.server';
import { fieldsOf } from '../../content/definitions';
import { loadChildren } from '../../content/children.server';
import { resolveItem, translationsOf } from '../../content/rows.server';

export interface LoadGlobalItemOptions {
  slug: string;
  /** Required for repeatable globals; ignored for flat (uses slug as id). */
  itemId?: string;
  user: { id: string } | null;
  /** Locale for localized globals; defaults to `content.i18n.default`. */
  locale?: string;
}

export interface LoadGlobalItemResult {
  item: Record<string, any>;
  isNewItem: boolean;
  global: {
    id: string;
    name: { singular: string; plural: string };
    slug: string;
    description: string | null;
    dataType: string;
    fields: Record<string, any>;
    options: Record<string, any>;
    created_at: Date;
    updated_at: Date;
  };
  // Localization
  localized: boolean;
  availableLocales: string[];
  currentLocale: string | null;
  translatedLocales: string[];
}

export async function loadGlobalItem(opts: LoadGlobalItemOptions): Promise<LoadGlobalItemResult> {
  const { slug, locale } = opts;

  // Get global definition from database
  const globalTypeRow = await db.query.globalTypes.findFirst({
    where: (globalTypes: any, { eq }: any) => eq(globalTypes.slug, slug)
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
    description: globalTypeRow.description,
    dataType: globalTypeRow.data_type,
    fields: fieldsOf('global', globalTypeRow.slug),
    options: globalTypeRow.options ? JSON.parse(globalTypeRow.options) : {},
    created_at: globalTypeRow.created_at,
    updated_at: globalTypeRow.updated_at
  };

  const isFlat = globalDefinition.dataType === 'flat';
  let itemId = isFlat ? slug : opts.itemId!;

  // Localization detection
  const isLocalized = (fieldConfigurations as any).globals?.[slug]?.localized === true;
  const { locales: contentLocales, defaultLocale } = getContentSettings();

  if (isLocalized && (!contentLocales || contentLocales.length === 0 || !defaultLocale)) {
    throw new Error(
      `Global '${slug}' is marked \`localized: true\` but \`content.i18n.locales\` / \`content.i18n.default\` aren't configured in \`templates/settings.ts\`.`
    );
  }

  const currentLocale: string | null = isLocalized ? locale || defaultLocale || null : null;
  const availableLocales = isLocalized ? (contentLocales as string[]) : [];

  let item: Record<string, any>;
  let isNewItem = false;

  const globalTable = schema[`global_${slug}` as keyof typeof schema];
  if (!globalTable) {
    const err = new Error(`Global table for '${slug}' not found`) as Error & {
      notFound?: boolean;
    };
    err.notFound = true;
    throw err;
  }

  // A flat global is its slug; a repeatable item is an id or, for pretty
  // URLs, a slug. A missing translation opens pre-filled from the default.
  const options = {
    locale: currentLocale,
    missing: 'prefill' as const,
    deleted: 'include' as const
  };
  const resolved = isFlat
    ? await resolveItem('global', slug, {}, options)
    : itemId === 'new'
      ? null
      : ((await resolveItem('global', slug, { id: itemId }, options)) ??
        (await resolveItem('global', slug, { slug: itemId }, options)));

  if (resolved) {
    itemId = resolved.itemId;
    item = resolved.row as Record<string, any>;
  } else if (isFlat) {
    // Flat globals always exist once their type is registered: create the
    // singleton with its defaults
    const defaultItem: Record<string, any> = {
      id: slug,
      created_at: getCurrentTimestamp(),
      updated_at: getCurrentTimestamp()
    };
    for (const [fieldName, fieldDef] of Object.entries(globalDefinition.fields)) {
      const fieldConfig = fieldDef as any;
      if (fieldConfig.default !== undefined && (globalTable as any)[fieldName]) {
        defaultItem[fieldName] = fieldConfig.default;
      }
    }
    await db.insert(globalTable).values(defaultItem);
    item = defaultItem;
    isNewItem = true;
    if (isLocalized && currentLocale) {
      item.locale = currentLocale;
      item._localeId = null;
    }
  } else {
    isNewItem = true;
    const statusDefault = (globalDefinition.fields as any)?.status?.default ?? 'published';
    // A real UUID, so saving doesn't persist the literal 'new' route param
    item = {
      id: itemId === 'new' ? randomUUID() : itemId,
      title: `New ${globalDefinition.name.singular}`,
      status: statusDefault,
      created_at: getCurrentTimestamp(),
      updated_at: getCurrentTimestamp()
    };
    if (isLocalized && currentLocale) {
      item.locale = currentLocale;
      item._localeId = null;
    }
  }

  // Child data hangs off the Owner: the translation when localized (the
  // default locale's when pre-filling)
  const entityIdForChildren = resolved?.ownerId ?? item.id;

  // Tags, relations, arrays (with their nested rows and files), files and
  // reverse fields, as the editor forms edit them
  await loadChildren('global', slug, item, {
    ownerId: entityIdForChildren,
    mode: 'editor',
    fields: globalDefinition.fields
  });

  // Localized-prefill path: array rows just loaded belong to the source
  // translation. Fresh ids make the save insert copies for the new
  // translation, and give the form stable keys for {#each} between load and
  // save.
  if ((item as any)._localePrefilledFrom) {
    for (const [fieldName, fieldDef] of Object.entries(globalDefinition.fields)) {
      const fd: any = fieldDef;
      if (fd?.type === 'array' && Array.isArray((item as any)[fieldName])) {
        reidRows((item as any)[fieldName]);
      }
    }
  }

  // Translated locales for the switcher
  let translatedLocales: string[] = [];
  if (isLocalized && !isNewItem) {
    translatedLocales = ((await translationsOf('global', slug, [item.id])).get(item.id) ?? []).map(
      (t) => t.locale
    );
  }

  return {
    item,
    isNewItem,
    global: globalDefinition,
    localized: isLocalized,
    availableLocales,
    currentLocale,
    translatedLocales
  };
}
