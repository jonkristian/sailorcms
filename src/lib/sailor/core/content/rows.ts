// The row resolver: which main row and which translation row back an item,
// and the merged row readers see. One place for the localized/plain split,
// missing-translation rules and the deleted/status filters.
//
// Built by `createRowResolver({ db, schema, definitions, settings })` so tests
// can hand it the fixture database; `rows.server.ts` holds the app's instance.

import { aliasedTable, and, eq, inArray, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm';
import {
  localesForeignKey,
  localesTable,
  mainTable,
  type EntityKind,
  type FieldConfig
} from './storage';

// Drizzle tables are looked up by name at runtime.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;

type ContentKind = Exclude<EntityKind, 'block'>;

/**
 * What to do when the item has no translation in the requested locale:
 * - `strict`: no row
 * - `fallback`: the default locale's row, marked `isFallback` + `requestedLocale`
 * - `prefill`: the default locale's content as a draft for the requested
 *   locale (`_localeId: null`, `_localePrefilledFrom`), for the editor
 * - `require`: throw, for writes that need the translation to exist
 */
export type MissingTranslation = 'strict' | 'fallback' | 'prefill' | 'require';

/** Which rows soft delete leaves visible. */
export type DeletedFilter = 'live' | 'include' | 'only';

export interface ResolveOptions {
  /** Defaults to the default locale. Ignored for plain entities. */
  locale?: string | null;
  /** Defaults to the settings' `content.i18n.fallback`: `fallback`, or `strict`. */
  missing?: MissingTranslation;
  /** Only rows with this status (the translation's when localized). `'all'` or unset: any. */
  status?: string;
  /** Defaults to `live`. */
  deleted?: DeletedFilter;
}

export interface ResolvedItem {
  /** Main row and translation merged: `id` is the main id. */
  row: Record<string, unknown>;
  /** The main row id. */
  itemId: string;
  /**
   * The id child data (arrays, files, relations, tags, blocks) hangs off: the
   * translation row when localized (the default locale's when falling back or
   * prefilling), otherwise the item. Null for a localized item with no
   * translation at all.
   */
  ownerId: string | null;
  /** The translation row backing `row`, null when plain or prefilled. */
  localeId: string | null;
  /** The locale `row` is in; null when plain. */
  locale: string | null;
}

/** An item's translation, as `translationsOf` lists it. */
export interface Translation {
  locale: string;
  localeId: string;
  slug?: string | null;
  status?: string | null;
  updated_at?: unknown;
  noindex?: boolean | null;
}

export interface ListOptions {
  /** Defaults to the default locale. Ignored for plain entities. */
  locale?: string | null;
  /**
   * `fallback`: items without the requested translation show in the default
   * locale, marked `isFallback`. `any`: in the default locale, else in any
   * locale they have. `strict`: they're left out. Defaults to the settings'
   * `content.i18n.fallback`.
   */
  missing?: 'strict' | 'fallback' | 'any';
  /** Only rows with this status (the translation's when localized). */
  status?: string;
  /** Defaults to `live`. */
  deleted?: DeletedFilter;
}

/** One listed item, as a list query selects it. */
export interface ListedRow {
  id: string;
  ownerId: string;
  isFallback?: unknown;
}

export interface RowDeps {
  db: Loose;
  schema: Record<string, Loose>;
  /** `generated/fields.ts`'s `fieldConfigurations`. */
  definitions: Partial<Record<'collections' | 'globals', Record<string, FieldConfig>>>;
  settings: () => { defaultLocale?: string | null; fallback?: 'default' | 'strict' };
}

const GROUP = { collection: 'collections', global: 'globals' } as const;

export function createRowResolver(deps: RowDeps) {
  const { db } = deps;

  const byName = new Map<string, Loose>();
  for (const value of Object.values(deps.schema)) {
    const name = value?.[Symbol.for('drizzle:Name')];
    if (typeof name === 'string') byName.set(name, value);
  }
  const table = (name: string): Loose => byName.get(name);
  // `Object.hasOwn`: column names can come from query parameters, and every
  // object inherits `constructor` and friends
  const has = (t: Loose, column: string): boolean =>
    !!t && Object.hasOwn(t, column) && !!t[column]?.name;

  /** The tables behind an entity, or null when its definition or tables are missing. */
  function tablesOf(kind: ContentKind, slug: string) {
    const definition = deps.definitions[GROUP[kind]]?.[slug];
    const main = table(mainTable(kind, slug));
    if (!definition || !main) return null;
    const locales = definition.localized === true ? table(localesTable(kind, slug)) : null;
    if (definition.localized === true && !locales) return null;
    return {
      definition,
      main,
      locales,
      fk: localesForeignKey(slug),
      flat: kind === 'global' && definition.dataType === 'flat'
    };
  }

  function deletedFilter(t: Loose, deleted: DeletedFilter = 'live'): SQL | undefined {
    if (!has(t, 'deleted_at') || deleted === 'include') return undefined;
    return deleted === 'only' ? isNotNull(t.deleted_at) : isNull(t.deleted_at);
  }

  function statusFilter(t: Loose, status?: string): SQL | undefined {
    if (!status || status === 'all' || !has(t, 'status')) return undefined;
    return eq(t.status, status);
  }

  function missingMode(opts: ResolveOptions): MissingTranslation {
    if (opts.missing) return opts.missing;
    return deps.settings().fallback === 'strict' ? 'strict' : 'fallback';
  }

  /** A main row and a translation, merged the way readers expect. */
  function merge(main: Loose, translation: Loose, fk: string): Record<string, unknown> {
    const { id: localeId, [fk]: _mainId, ...content } = translation;
    void _mainId;
    return { ...main, ...content, id: main.id, _localeId: localeId };
  }

  /**
   * Resolve one item by id or slug (a flat global needs neither). Returns
   * null when there's no such live item, or no translation to show under
   * `strict`. Throws under `require` when the translation is missing.
   */
  async function resolveItem(
    kind: ContentKind,
    slug: string,
    ref: { id?: string | null; slug?: string | null } = {},
    opts: ResolveOptions = {}
  ): Promise<ResolvedItem | null> {
    const t = tablesOf(kind, slug);
    if (!t) return null;
    const { main, locales, fk } = t;
    const id = t.flat ? slug : ref.id;

    if (!locales) {
      const conditions = [
        id ? eq(main.id, id) : ref.slug && has(main, 'slug') ? eq(main.slug, ref.slug) : null,
        deletedFilter(main, opts.deleted),
        statusFilter(main, opts.status)
      ];
      if (!conditions[0]) return null;
      const [row] = await db
        .select()
        .from(main)
        .where(and(...(conditions.filter(Boolean) as SQL[])))
        .limit(1);
      return row ? { row, itemId: row.id, ownerId: row.id, localeId: null, locale: null } : null;
    }

    const defaultLocale = deps.settings().defaultLocale ?? null;
    const locale = opts.locale || defaultLocale;
    if (!locale) return null;
    const missing = missingMode(opts);

    // By slug: the requested locale's slug, else the default locale's
    let itemId = id ?? null;
    if (!itemId && ref.slug) {
      for (const scope of [locale, defaultLocale]) {
        if (!scope || itemId) continue;
        const [hit] = await db
          .select({ id: locales[fk] })
          .from(locales)
          .where(and(eq(locales.slug, ref.slug), eq(locales.locale, scope)))
          .limit(1);
        itemId = hit?.id ?? null;
      }
    }
    if (!itemId) return null;

    const [mainRow] = await db
      .select()
      .from(main)
      .where(and(...[eq(main.id, itemId), deletedFilter(main, opts.deleted)].filter(Boolean)))
      .limit(1);
    if (!mainRow) return null;

    const translation = async (scope: string, withStatus: boolean) => {
      const [row] = await db
        .select()
        .from(locales)
        .where(
          and(
            ...[
              eq(locales[fk], itemId),
              eq(locales.locale, scope),
              withStatus ? statusFilter(locales, opts.status) : undefined
            ].filter(Boolean)
          )
        )
        .limit(1);
      return row ?? null;
    };

    const own = await translation(locale, missing !== 'prefill');
    if (own) {
      return {
        row: merge(mainRow, own, fk),
        itemId,
        ownerId: own.id,
        localeId: own.id,
        locale
      };
    }

    if (missing === 'require') {
      throw new Error(`'${slug}' item ${itemId} has no '${locale}' translation yet`);
    }
    const canBorrow =
      (missing === 'fallback' || missing === 'prefill') &&
      defaultLocale &&
      defaultLocale !== locale;
    const source = canBorrow ? await translation(defaultLocale!, missing === 'fallback') : null;

    if (missing === 'fallback') {
      if (!source) return null;
      return {
        row: { ...merge(mainRow, source, fk), isFallback: true, requestedLocale: locale },
        itemId,
        ownerId: source.id,
        localeId: source.id,
        locale: defaultLocale
      };
    }
    if (missing === 'prefill') {
      // An editable draft: the default locale's content, saved as a new translation
      const row = source
        ? { ...merge(mainRow, source, fk), _localeId: null, _localePrefilledFrom: defaultLocale }
        : { ...mainRow, _localeId: null };
      return {
        row: { ...row, locale },
        itemId,
        ownerId: source?.id ?? null,
        localeId: null,
        locale
      };
    }
    return null;
  }

  /** Every translation of the given items, by main id. */
  async function translationsOf(
    kind: ContentKind,
    slug: string,
    itemIds: string[]
  ): Promise<Map<string, Translation[]>> {
    const out = new Map<string, Translation[]>();
    const t = tablesOf(kind, slug);
    if (!t?.locales || itemIds.length === 0) return out;
    const { locales, fk } = t;
    const rows: Loose[] = await db
      .select({
        itemId: locales[fk],
        locale: locales.locale,
        localeId: locales.id,
        ...(has(locales, 'slug') ? { slug: locales.slug } : {}),
        ...(has(locales, 'status') ? { status: locales.status } : {}),
        ...(has(locales, 'updated_at') ? { updated_at: locales.updated_at } : {}),
        ...(has(locales, 'noindex') ? { noindex: locales.noindex } : {})
      })
      .from(locales)
      .where(inArray(locales[fk], itemIds))
      .orderBy(locales.locale);
    for (const { itemId, ...translation } of rows) {
      if (!out.has(itemId)) out.set(itemId, []);
      out.get(itemId)!.push(translation);
    }
    return out;
  }

  /**
   * The table holding an entity's title, slug, status and sort, and how to
   * join it to the main table: the `locale` translation (default locale when
   * unset) when localized, the main table itself otherwise. Joins are LEFT,
   * so an item missing that translation still shows, with empty columns.
   */
  function contentOf(kind: ContentKind, slug: string, locale?: string | null) {
    const t = tablesOf(kind, slug);
    if (!t) return null;
    const { main, locales, fk } = t;
    if (!locales) {
      return {
        main,
        content: main,
        on: null as SQL | null,
        localized: false,
        column: (c: string) => (has(main, c) ? main[c] : null)
      };
    }
    const scope = locale || deps.settings().defaultLocale;
    return {
      main,
      content: locales,
      on: and(eq(locales[fk], main.id), eq(locales.locale, scope ?? '')) as SQL,
      localized: true,
      column: (c: string) => (has(locales, c) ? locales[c] : has(main, c) ? main[c] : null)
    };
  }

  /**
   * Titles and slugs for items, by main id, from the `locale` translation
   * (default locale when unset) when localized. Deleted items are left out.
   */
  async function labelsOf(
    kind: ContentKind,
    slug: string,
    itemIds: string[],
    locale?: string | null
  ): Promise<Map<string, { title: string | null; slug: string | null }>> {
    const out = new Map<string, { title: string | null; slug: string | null }>();
    const source = contentOf(kind, slug, locale);
    if (!source || itemIds.length === 0) return out;
    const title = source.column('title');
    const slugColumn = source.column('slug');
    let query = db
      .select({
        id: source.main.id,
        ...(title ? { title } : {}),
        ...(slugColumn ? { slug: slugColumn } : {})
      })
      .from(source.main);
    if (source.on) query = query.leftJoin(source.content, source.on);
    const rows: Loose[] = await query.where(
      and(...[inArray(source.main.id, itemIds), deletedFilter(source.main)].filter(Boolean))
    );
    for (const row of rows) out.set(row.id, { title: row.title ?? null, slug: row.slug ?? null });
    return out;
  }

  /**
   * The pieces of a list query over an entity. Localized entities LEFT JOIN
   * the requested translation and, when falling back, the default one;
   * `column` picks the requested translation's value, else the default's.
   * Select at least `{ id: source.main.id, ownerId: source.ownerId,
   * isFallback: source.isFallback }`, build with `source.from(selection)`,
   * filter with `and(...source.where, ...yours)`, then `hydrate` the page.
   */
  function listSource(kind: ContentKind, slug: string, opts: ListOptions = {}) {
    const t = tablesOf(kind, slug);
    if (!t) return null;
    const { main, locales, fk } = t;

    if (!locales) {
      const column = (c: string): Loose => (has(main, c) ? main[c] : null);
      const where = [deletedFilter(main, opts.deleted), statusFilter(main, opts.status)];
      return {
        main,
        localized: false,
        locale: null as string | null,
        column,
        ownerId: main.id as Loose,
        isFallback: sql<number>`0`,
        where: where.filter(Boolean) as SQL[],
        from: (selection: Record<string, Loose>) => db.select(selection).from(main).$dynamic()
      };
    }

    const defaultLocale = deps.settings().defaultLocale ?? null;
    const locale = opts.locale || defaultLocale || '';
    const missing = opts.missing ?? (deps.settings().fallback === 'strict' ? 'strict' : 'fallback');
    const own = aliasedTable(locales, 'own_translation');
    const base =
      missing === 'any' || (missing === 'fallback' && defaultLocale && defaultLocale !== locale)
        ? aliasedTable(locales, 'base_translation')
        : null;

    const column = (c: string): Loose => {
      if (!has(locales, c)) return has(main, c) ? main[c] : null;
      return base
        ? sql`CASE WHEN ${own.id} IS NOT NULL THEN ${own[c]} ELSE ${base[c]} END`
        : own[c];
    };
    // A translation in another status doesn't count, so a draft translation
    // falls back to the default locale like a missing one
    const status =
      opts.status && opts.status !== 'all' && has(locales, 'status') ? opts.status : null;
    const joinOn = (alias: Loose, scope: string) =>
      and(
        ...[
          eq(alias[fk], main.id),
          eq(alias.locale, scope),
          status ? eq(alias.status, status) : undefined
        ].filter(Boolean)
      );
    // `any`: the default locale's translation if it has one, else its first
    const pick = aliasedTable(locales, 'pick_translation');
    const anyTranslation = (alias: Loose) =>
      eq(
        alias.id,
        sql`(${db
          .select({ id: pick.id })
          .from(pick)
          .where(
            and(
              ...[eq(pick[fk], main.id), status ? eq(pick.status, status) : undefined].filter(
                Boolean
              )
            )
          )
          .orderBy(
            sql`CASE WHEN ${pick.locale} = ${defaultLocale ?? ''} THEN 0 ELSE 1 END`,
            pick.locale
          )
          .limit(1)})`
      );
    const where = [
      deletedFilter(main, opts.deleted),
      base ? or(isNotNull(own.id), isNotNull(base.id)) : isNotNull(own.id)
    ];
    return {
      main,
      localized: true,
      locale: locale as string | null,
      column,
      ownerId: (base ? sql<string>`COALESCE(${own.id}, ${base.id})` : own.id) as Loose,
      isFallback: base
        ? sql<number>`CASE WHEN ${own.id} IS NULL THEN 1 ELSE 0 END`
        : sql<number>`0`,
      where: where.filter(Boolean) as SQL[],
      from: (selection: Record<string, Loose>) => {
        let query = db.select(selection).from(main).leftJoin(own, joinOn(own, locale)).$dynamic();
        if (base) {
          query = query.leftJoin(
            base,
            missing === 'any' ? anyTranslation(base) : joinOn(base, defaultLocale!)
          );
        }
        return query;
      }
    };
  }

  /**
   * Full rows for a page of listed items, in order: main rows with their
   * translation merged in (marked `isFallback` + `requestedLocale` when the
   * default locale stood in).
   */
  async function hydrate(
    kind: ContentKind,
    slug: string,
    listed: ListedRow[],
    requestedLocale?: string | null
  ): Promise<Record<string, unknown>[]> {
    const t = tablesOf(kind, slug);
    if (!t || listed.length === 0) return [];
    const { main, locales, fk } = t;
    const ids = listed.map((row) => row.id);
    const mains: Loose[] = await db.select().from(main).where(inArray(main.id, ids));
    const mainById = new Map(mains.map((row) => [row.id, row]));
    if (!locales) return listed.map((row) => mainById.get(row.id)).filter(Boolean);

    const translations: Loose[] = await db
      .select()
      .from(locales)
      .where(inArray(locales.id, listed.map((row) => row.ownerId).filter(Boolean)));
    const translationById = new Map(translations.map((row) => [row.id, row]));
    const out: Record<string, unknown>[] = [];
    for (const row of listed) {
      const mainRow = mainById.get(row.id);
      const translation = translationById.get(row.ownerId);
      if (!mainRow || !translation) continue;
      const merged = merge(mainRow, translation, fk);
      out.push(
        Number(row.isFallback)
          ? { ...merged, isFallback: true, requestedLocale: requestedLocale ?? null }
          : merged
      );
    }
    return out;
  }

  return {
    resolveItem,
    translationsOf,
    contentOf,
    labelsOf,
    listSource,
    hydrate,
    deletedFilter,
    statusFilter
  };
}

export type RowResolver = ReturnType<typeof createRowResolver>;
