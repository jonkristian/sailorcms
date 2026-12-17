// Audiences on the page, when the visitor picks the side. Every side's blocks are in
// the HTML; `data-audience` on <html> says which side shows, and CSS hides the rest.
// Pure and DOM-optional: the hooks render the scripts, the runtime reuses the swap.

import { audiencesOf } from './audiences';

/** Remembers the visitor's side between visits. */
export const AUDIENCE_COOKIE = 'sailor_audience';
/** Shares a side in a link: `/?for=developers`. */
export const AUDIENCE_PARAM = 'for';

/**
 * The id a one-sided block's anchor gets while `side` shows: the plain anchor when the
 * block is for that side, else the anchor with its first side added
 * (`features--developers`), so the visible block owns the plain id.
 */
export function anchorFor(anchor: string, audiences: unknown, side: string): string {
  const list = audiencesOf(audiences);
  if (list.length === 0 || list.includes(side)) return anchor;
  return `${anchor}--${list[0]}`;
}

interface AnchorElement {
  id: string;
  getAttribute(name: string): string | null;
}

/** Give every one-sided block under `root` the id for `side`. */
export function swapAnchors(
  root: { querySelectorAll(selector: string): ArrayLike<AnchorElement> },
  side: string
): void {
  const elements = root.querySelectorAll('[data-anchor][data-audiences]');
  for (let i = 0; i < elements.length; i++) {
    const el = elements[i];
    el.id = anchorFor(
      el.getAttribute('data-anchor') ?? '',
      el.getAttribute('data-audiences'),
      side
    );
  }
}

const cssString = (value: string) => JSON.stringify(value);

/** Hides blocks for the other sides, one rule per side. */
export function audienceCss(sides: string[]): string {
  return sides
    .map(
      (side) =>
        // !important: it has to beat whatever display the site gives its blocks
        `html[data-audience=${cssString(side)}] [data-audiences]:not([data-audiences~=${cssString(side)}]){display:none!important}`
    )
    .join('');
}

/**
 * Runs in <head> before the page is drawn: the side from `?for=` (remembered in the
 * cookie) or the cookie, set on <html>. Without either, the server's default stays.
 */
export function audienceHeadScript(sides: string[]): string {
  const json = JSON.stringify(sides).replace(/</g, '\\u003c');
  return `(function(){var s=${json},d=document.documentElement,a=new URLSearchParams(location.search).get(${JSON.stringify(AUDIENCE_PARAM)});if(s.indexOf(a)>=0){document.cookie=${JSON.stringify(AUDIENCE_COOKIE + '=')}+a+";path=/;max-age=31536000;samesite=lax"}else{var m=document.cookie.match(/(?:^|; )${AUDIENCE_COOKIE}=([^;]*)/);a=m&&m[1]}if(s.indexOf(a)>=0)d.setAttribute("data-audience",a)})()`;
}

/**
 * Runs at the end of <body>, once the blocks exist and before the browser jumps to a
 * `#anchor`: the visible side's blocks take the plain ids. Same rule as `anchorFor`.
 */
export function audienceBodyScript(): string {
  return `(function(){var s=document.documentElement.getAttribute("data-audience");if(!s)return;var e=document.querySelectorAll("[data-anchor][data-audiences]");for(var i=0;i<e.length;i++){var l=e[i].getAttribute("data-audiences").split(/\\s+/),n=e[i].getAttribute("data-anchor");e[i].id=l.indexOf(s)>=0?n:n+"--"+l[0]}})()`;
}

/**
 * The page's audience markup: <html> gets the default side, <head> the CSS and the
 * side script, and </body> the anchor swap. Applied to each chunk of the response.
 */
export function injectAudienceMarkup(
  html: string,
  config: { options: Array<{ value: string }>; default: string },
  nonce?: string
): string {
  const sides = config.options.map((o) => o.value);
  const nonceAttr = nonce ? ` nonce="${nonce}"` : '';
  return html
    .replace(/<html(\s[^>]*)?>/, (_match, attrs = '') => {
      const cleaned = attrs.replace(/\s+data-audience="[^"]*"/i, '');
      return `<html data-audience="${config.default}"${cleaned}>`;
    })
    .replace(
      '</head>',
      `<style${nonceAttr}>${audienceCss(sides)}</style><script${nonceAttr}>${audienceHeadScript(sides)}</script></head>`
    )
    .replace('</body>', `<script${nonceAttr}>${audienceBodyScript()}</script></body>`);
}
