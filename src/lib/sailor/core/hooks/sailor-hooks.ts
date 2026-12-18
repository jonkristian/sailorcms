/**
 * Main Sailor hooks handler - single entry point for all hook logic
 */

import { isAdminPath } from '../utils/admin-path';
import { redirect, error, isHttpError, isRedirect, type RequestEvent } from '@sveltejs/kit';
import type { ResolveOptions } from '@sveltejs/kit/hooks';
import { AsyncLocalStorage } from 'node:async_hooks';
import { auth } from 'sailorcms/core/auth.server';
import { roleCan } from 'sailorcms/core/security.server';
import { MCP_PATH, handleMcp } from 'sailorcms/core/mcp/endpoint.server';
import { handleSailorLogging, log } from 'sailorcms/core/utils/logger';
import { initializeDatabase } from 'sailorcms/core/db/index.server';
import {
  baseLocale,
  cookieName as paraglideCookieName,
  cookieMaxAge as paraglideCookieMaxAge,
  locales,
  overwriteGetLocale,
  type Locale
} from '$sailor/i18n/paraglide/runtime';
import { resolvePreferences } from 'sailorcms/core/utils/user-preferences';
import { ensureGeneratedFreshness } from 'sailorcms/core/utils/generator-freshness';
import {
  countRedirectHit,
  findRedirect,
  recordBrokenLink
} from 'sailorcms/core/redirects/redirects.server';
import { redirectLocation } from 'sailorcms/core/redirects/paths';
import { getAudienceConfig } from '../settings/audiences';
import { injectAudienceMarkup } from '../content/audience-page';

// Per-request locale via the official Paraglide pattern: we own a single
// AsyncLocalStorage, override `getLocale()` once at module load to read from
// it, and wrap each request's `resolve(event)` in `localeStore.run(locale)`
// after we know the user's preference. This sidesteps the bundled
// `paraglideMiddleware` (whose cookie/global strategies resolve too early —
// before we know the user) while still giving us request-safe scoping.
const localeStore = new AsyncLocalStorage<Locale>();
overwriteGetLocale(() => localeStore.getStore() ?? baseLocale);

// Pick the best Paraglide locale from a comma-separated `Accept-Language`
// header. Tries each tag (and its language-only prefix, e.g. `nb` from `nb-NO`)
// in q-weighted order against the available locales; returns the first hit
// or null if nothing matches. Tolerant of malformed q-values.
function pickLocaleFromAcceptLanguage(
  header: string | null | undefined,
  available: readonly string[]
): string | null {
  if (!header) return null;
  const tags = header
    .split(',')
    .map((part) => {
      const [tag, ...params] = part
        .trim()
        .split(';')
        .map((s) => s.trim());
      const qParam = params.find((p) => p.startsWith('q='));
      const q = qParam ? Number.parseFloat(qParam.slice(2)) : 1;
      return { tag, q: Number.isFinite(q) ? q : 0 };
    })
    .filter(({ tag, q }) => tag && q > 0)
    .sort((a, b) => b.q - a.q);

  const lowerAvailable = available.map((l) => l.toLowerCase());
  for (const { tag } of tags) {
    const lower = tag.toLowerCase();
    // Exact match (e.g. `nb-NO`)
    const exact = lowerAvailable.indexOf(lower);
    if (exact !== -1) return available[exact];
    // Language-prefix match (e.g. `en` matches `en-US` or just `en`)
    const prefix = lower.split('-')[0];
    const prefixHit = lowerAvailable.findIndex((l) => l === prefix || l.startsWith(`${prefix}-`));
    if (prefixHit !== -1) return available[prefixHit];
  }
  return null;
}

function resolveRequestLocale(
  user: User | null | undefined,
  acceptLanguage: string | null
): Locale {
  const prefs = resolvePreferences(user?.preferences);
  const explicit = prefs.language;

  // Explicit user preference wins, if it matches an available locale.
  if (explicit && explicit !== 'auto' && (locales as readonly string[]).includes(explicit)) {
    return explicit as Locale;
  }

  // 'auto' or unset → use Accept-Language header.
  const fromHeader = pickLocaleFromAcceptLanguage(acceptLanguage, locales);
  if (fromHeader) return fromHeader as Locale;

  return baseLocale;
}

// Initialize database on server startup (avoid top-level await). The local
// `dbInitialized` flag we used to keep here drifted from index.server.ts on
// HMR — Vite would reload index.server.ts (nulling dbInstance/dbPromise) while
// this module stayed cached at `dbInitialized = true`, so the next request
// early-returned and then hit "Database not initialized" on the proxy.
// `initializeDatabase()` is already idempotent via its own `dbPromise` memo,
// so awaiting it unconditionally per request is correct AND HMR-safe.
async function ensureDatabaseInitialized() {
  await initializeDatabase();
}

type User = {
  id: string;
  email: string;
  name: string;
  role: string;
  image?: string | null;
  preferences?: string | null;
};

/**
 * Check route access using better-auth permissions directly
 */
async function checkRouteAccess(pathname: string, user: User | null | undefined): Promise<void> {
  // Public routes that don't require authentication
  const publicRoutes = [
    '/sailor/auth/login',
    '/sailor/auth/signup',
    '/sailor/api/auth',
    '/sailor/api/images'
  ];

  // Check if this is a public route
  if (publicRoutes.some((route) => pathname.startsWith(route))) {
    return;
  }

  // All /sailor routes require authentication (authorization handled by individual routes)
  if (isAdminPath(pathname) && !pathname.startsWith('/sailor/auth/')) {
    if (!user?.id) {
      throw redirect(302, '/sailor/auth/login');
    }
  }
}

export interface SailorHookOptions {
  /**
   * Resolve the public-site content locale for the current request. Called
   * for non-admin routes; should return a BCP-47 content locale (e.g.
   * `'nb-NO'`) or a falsy value (null / undefined) if the route isn't a
   * localized public path.
   *
   * Returns `string | null | undefined` so consumers can chain sailor helpers
   * without casting — both `urlToContentLocale` (returns `string | null`) and
   * `getContentSettings().defaultLocale` (returns `string | undefined`) flow
   * through naturally.
   *
   * When a non-falsy value is returned, sailor:
   *   1. Stamps `event.locals.contentLocale` for downstream loaders.
   *   2. Rewrites `<html lang="...">` to the resolved locale on the response.
   *
   * Typical use with sailor's URL-alias helpers:
   * ```ts
   * import { urlToContentLocale, getContentSettings } from 'sailorcms/utils/i18n';
   *
   * handleSailorHooks(event, resolve, {
   *   resolveContentLocale: (event) => {
   *     const seg = event.url.pathname.split('/')[1];
   *     return urlToContentLocale(seg) ?? getContentSettings().defaultLocale;
   *   }
   * });
   * ```
   *
   * Admin routes (`/sailor/*`) ignore this — they use paraglide for their
   * UI locale.
   */
  resolveContentLocale?: (event: RequestEvent) => string | null | undefined;

  /**
   * Pick the visitor's side (`content.audiences`) on the server: from the session, a
   * cookie, a geo header, a sticky random pick. Return one of the configured sides, or a
   * falsy value for the default. Sailor sets `event.locals.audience` to it, and the site
   * renders `visibleBlocks(blocks, event.locals.audience)`.
   *
   * Without it the visitor picks: every side's blocks go out in the page and CSS shows
   * theirs, so the page is the same for everyone and caches as one. With it the page
   * differs per visitor, so set `Vary` on what it reads, or cache it privately.
   *
   * ```ts
   * handleSailorHooks(event, resolve, {
   *   resolveAudience: (event) => (event.locals.user ? 'members' : 'visitors')
   * });
   * ```
   */
  resolveAudience?: (event: RequestEvent) => string | null | undefined;
}

/**
 * Complete Sailor hooks handler - handles auth, logging, ACL, everything
 * Single entry point for hooks.server.ts
 */
export async function handleSailorHooks(
  event: RequestEvent,
  resolve: (event: RequestEvent, opts?: ResolveOptions) => Promise<Response>,
  options?: SailorHookOptions
): Promise<Response> {
  // Initialize database on first request
  await ensureDatabaseInitialized();

  // Dev-only: warn once if templates/ is newer than generated/ — catches the
  // "I edited a template, why isn't my change taking effect?" loop before
  // the user has to dig for it. Cached + production-skipped internally.
  void ensureGeneratedFreshness();

  return handleSailorLogging(event, async () => {
    // Handle auth API routes
    if (event.url.pathname.startsWith('/sailor/api/auth')) {
      return await auth.handler(event.request);
    }
    if (event.url.pathname === MCP_PATH) return handleMcp(event);

    return handleSailorRequest(event, resolve, options);
  });
}

async function handleSailorRequest(
  event: RequestEvent,
  resolve: (event: RequestEvent, opts?: ResolveOptions) => Promise<Response>,
  options?: SailorHookOptions
): Promise<Response> {
  // Get session for other routes
  const session = await auth.api.getSession({
    headers: event.request.headers
  });

  // Set up user and security object

  if (session?.user) {
    event.locals.user = {
      id: session.user.id,
      email: session.user.email,
      name: session.user.name || '',
      role: ((session.user as Record<string, unknown>).role as string) || 'user',
      image: ((session.user as Record<string, unknown>).image as string) || null,
      preferences:
        ((session.user as Record<string, unknown>).preferences as string | null | undefined) ?? null
    };
  }

  event.locals.security = {
    hasPermission: (action, resource) => roleCan(event.locals.user?.role, action, resource)
  };

  // Apply ACL protection for admin routes
  if (isAdminPath(event.url.pathname)) {
    // Redirect authenticated users away from auth pages
    if (event.url.pathname.startsWith('/sailor/auth/') && session?.user) {
      throw redirect(302, '/sailor');
    }

    // Better-auth route protection
    try {
      await checkRouteAccess(event.url.pathname, event.locals.user);
    } catch (err) {
      // Re-throw SvelteKit redirects and HTTP errors
      if (err instanceof Response) {
        throw err;
      }

      // A `redirect()` or `error()` raised by the access-control code is a
      // deliberate response, not a failure. This used to duck-type `status`
      // against 301/302 only, so 303/307/308 redirects and every `error(403)`
      // or `error(404)` were flattened into a 500.
      if (isHttpError(err) || isRedirect(err)) throw err;

      // Log and re-throw the original error for debugging
      log.error('Route protection error', {
        error: err,
        errorMessage: (err as Error)?.message,
        errorStack: (err as Error)?.stack,
        errorType: typeof err,
        errorConstructor: err?.constructor?.name,
        pathname: event.url.pathname,
        user: event.locals.user
      });
      throw error(500, 'Internal server error during access control check');
    }
  }

  // Resolve the user's preferred locale, then run `resolve(event)` inside
  // the AsyncLocalStorage scope. `getLocale()` reads from this store via
  // our `overwriteGetLocale` install at module load, so all `m.foo()` calls
  // during render see the right locale. Request-safe across concurrency.
  const locale = resolveRequestLocale(
    event.locals.user,
    event.request.headers.get('accept-language')
  );

  const isAdminRoute = isAdminPath(event.url.pathname);

  // Mirror the resolved locale into the admin runtime's cookie so the browser
  // picks up the same value after hydration; without it the admin flips back
  // to English a tick after first paint. Only for the admin and signed-in
  // users (who see its editing tools on the site): anonymous site responses
  // set no cookie, and the browser falls back to its own languages.
  if ((isAdminRoute || event.locals.user) && event.cookies.get(paraglideCookieName) !== locale) {
    event.cookies.set(paraglideCookieName, locale, {
      path: '/',
      maxAge: paraglideCookieMaxAge,
      httpOnly: false,
      sameSite: 'lax'
    });
  }

  // Stamp the admin tree's `<html lang>` from the active paraglide locale so
  // the admin UI's lang attribute tracks the user's language toggle (screen
  // readers, browser translation). Public-site `<html lang>` is resolved via
  // the optional `resolveContentLocale` hook option — when set, sailor
  // mirrors the resolved BCP-47 locale into `event.locals.contentLocale` AND
  // rewrites `<html lang>` on the response. Consumers without the hook
  // option keep owning their public-site lang attribute via `app.html` or
  // their own `transformPageChunk`.

  let publicLangForHtml: string | null = null;
  if (!isAdminRoute && options?.resolveContentLocale) {
    try {
      const resolved = options.resolveContentLocale(event);
      if (resolved) {
        event.locals.contentLocale = resolved;
        publicLangForHtml = resolved;
        // Note: SvelteKit's `event.depends()` is only available on load
        // function events, not on hook events — so the dep tag has to be
        // registered by the consumer inside their `load()` via
        // `dependsOnContentLocale(event)`. The hook can't pre-stamp it.
      }
    } catch (err) {
      log.warn('resolveContentLocale threw — falling back to no content locale', { error: err });
    }
  }

  // A client-side navigation renders its 404 in the browser, so a redirect
  // has to be found before the page loads. Full page loads look it up only
  // when the site answers 404, below, so live content always wins.
  const isPageRead =
    !isAdminRoute && (event.request.method === 'GET' || event.request.method === 'HEAD');
  if (isPageRead && event.isDataRequest) {
    const found = await findRedirect(event.url.pathname);
    if (found) {
      countRedirectHit(found.id);
      redirect(found.status, redirectLocation(found.to, event.url.search));
    }
  }

  // The site's layout sets `trailingSlash = 'ignore'`, so a path ending in a
  // slash reaches us: one hop to its redirect, else to the path without it.
  if (isPageRead && !event.isDataRequest && /.\/$/.test(event.url.pathname)) {
    const found = await findRedirect(event.url.pathname);
    if (found) countRedirectHit(found.id);
    const to = found?.to ?? (event.url.pathname.replace(/\/+$/, '') || '/');
    return new Response(null, {
      status: found?.status ?? 308,
      headers: { location: redirectLocation(to, event.url.search) }
    });
  }

  const langForHtml = isAdminRoute ? locale : publicLangForHtml;
  // When visitors pick their side, every side's blocks go out in the page and CSS shows
  // theirs (see audience-page.ts). When the site picks, only that side's are rendered.
  const audienceConfig = isAdminRoute ? null : getAudienceConfig();
  if (audienceConfig && options?.resolveAudience) {
    let picked: string | null | undefined = null;
    try {
      picked = options.resolveAudience(event);
    } catch (err) {
      log.warn('resolveAudience threw; showing the default side', { error: err });
    }
    event.locals.audience = audienceConfig.options.some((o) => o.value === picked)
      ? picked!
      : audienceConfig.default;
  }
  const audiences = options?.resolveAudience ? null : audienceConfig;
  const withLang = (html: string) =>
    langForHtml
      ? html.replace(/<html(\s+[^>]*)?>/, (_match, attrs) => {
          const cleaned = (attrs ?? '').replace(/\s+lang="[^"]*"/i, '');
          return `<html lang="${langForHtml}"${cleaned}>`;
        })
      : html;
  const response = await localeStore.run(locale, () =>
    resolve(
      event,
      langForHtml || audiences
        ? {
            transformPageChunk: ({ html }) => {
              const page = withLang(html);
              if (!audiences) return page;
              // Under a CSP, the inline scripts take the nonce SvelteKit gave its own
              const nonce = /<script[^>]*\snonce="([^"]+)"/.exec(page)?.[1];
              return injectAudienceMarkup(page, audiences, nonce);
            }
          }
        : undefined
    )
  );

  if (isAdminRoute) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  }

  if (isPageRead && !event.isDataRequest && response.status === 404) {
    const found = await findRedirect(event.url.pathname);
    if (found) {
      countRedirectHit(found.id);
      return new Response(null, {
        status: found.status,
        headers: { location: redirectLocation(found.to, event.url.search) }
      });
    }
    recordBrokenLink(event.url.pathname, event.request.headers.get('referer'));
  }

  return response;
}
