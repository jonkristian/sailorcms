// The visitor's side of the site, when they pick it (content.audiences in settings.ts).
// Every side's blocks are in the page; switching changes `data-audience` on <html>,
// which the CSS Sailor adds uses to show only that side's blocks.

import { createSubscriber } from 'svelte/reactivity';
import { afterNavigate, replaceState } from '$app/navigation';
import { page } from '$app/state';
import { getAudienceConfig } from 'sailorcms/core/settings/audiences';
import { AUDIENCE_COOKIE, AUDIENCE_PARAM, swapAnchors } from 'sailorcms/core/content/audience-page';

import { audiencesOf } from 'sailorcms/core/content/audiences';

export { shownTo } from 'sailorcms/core/content/audiences';
export { getAudienceConfig } from 'sailorcms/core/settings/audiences';

/** Fired on `window` after the side changes, with `{ audience }` as its detail. */
export const AUDIENCE_EVENT = 'sailor:audience';

const sides = () => getAudienceConfig()?.options.map((o) => o.value) ?? [];

// Until the page has hydrated, the side reads as the default, as the server rendered
// it, so the first render matches the server's HTML
let started = false;

const subscribe = createSubscriber((update) => {
  // After hydration, not during it: the side may differ from the server's default
  queueMicrotask(() => {
    started = true;
    update();
  });
  window.addEventListener(AUDIENCE_EVENT, update);
  return () => window.removeEventListener(AUDIENCE_EVENT, update);
});

function read(): string | null {
  const fallback = getAudienceConfig()?.default ?? null;
  if (!started || typeof document === 'undefined') return fallback;
  const side = document.documentElement.getAttribute('data-audience');
  return side && sides().includes(side) ? side : fallback;
}

/**
 * The side showing, reactive in components. On the server and while hydrating it's the
 * default side, since the server sends every side and can't know the visitor's.
 *
 * @example
 * ```svelte
 * <button aria-pressed={audience.current === 'business'} onclick={() => setAudience('business')}>
 *   Business
 * </button>
 * ```
 */
export const audience = {
  get current(): string | null {
    subscribe();
    return read();
  }
};

/**
 * Show `side`: blocks for it appear and the rest hide, without loading anything. The
 * side is remembered in a cookie, and `?for=` leaves the address bar.
 */
export function setAudience(side: string): void {
  if (!sides().includes(side) || typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-audience', side);
  document.cookie = `${AUDIENCE_COOKIE}=${side};path=/;max-age=31536000;samesite=lax`;
  swapAnchors(document, side);
  if (page.url.searchParams.has(AUDIENCE_PARAM)) {
    const url = new URL(page.url.href);
    url.searchParams.delete(AUDIENCE_PARAM);
    replaceState(url, page.state);
  }
  window.dispatchEvent(new CustomEvent(AUDIENCE_EVENT, { detail: { audience: side } }));
}

/** A link to `url` (the current page by default) showing `side`: `/?for=developers`. */
export function audienceHref(side: string, url: string = page.url.href): string {
  const target = new URL(url, typeof location === 'undefined' ? 'http://localhost' : location.href);
  target.searchParams.set(AUDIENCE_PARAM, side);
  return `${target.pathname}${target.search}${target.hash}`;
}

/**
 * Call once in the site's root layout. Follows `?for=` on every navigation, client-side
 * ones and links in content included (the head script only sees full loads), and takes
 * it out of the address bar, so a copied address doesn't carry the side along.
 *
 * @example
 * ```svelte
 * <script>
 *   import { watchAudience } from 'sailorcms/utils/audience';
 *   watchAudience();
 * </script>
 * ```
 */
export function watchAudience(): void {
  afterNavigate((nav) => {
    const side = nav.to?.url.searchParams.get(AUDIENCE_PARAM);
    if (side && sides().includes(side)) setAudience(side);
  });
}

/**
 * `loading` for images in a block: `'lazy'` when the block is for some sides only, so
 * images in hidden blocks never load. Lazy images already in view still load at once.
 *
 * @example
 * ```svelte
 * <img src={src} alt={alt} loading={imageLoading(block)} />
 * ```
 */
export function imageLoading(
  block: { audiences?: unknown } | null | undefined
): 'lazy' | undefined {
  return getAudienceConfig() && audiencesOf(block?.audiences).length ? 'lazy' : undefined;
}
