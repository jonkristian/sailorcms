// Site paths as redirects store and match them. Pure, so the request hook
// and the admin agree on what counts as the same path.

/** Longest path recorded or matched; longer ones are probes, not pages. */
export const MAX_PATH_LENGTH = 500;

/**
 * A path as stored: decoded, without query or hash, without a trailing
 * slash (except the root), starting with `/`. Null when it isn't a path.
 */
export function normalizePath(input: string): string | null {
  let path = input.trim();
  if (!path) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(path)) {
    try {
      path = new URL(path).pathname;
    } catch {
      return null;
    }
  }
  path = path.split(/[?#]/)[0];
  try {
    path = decodeURI(path);
  } catch {
    // Keep malformed escapes as they came
  }
  if (!path.startsWith('/')) path = `/${path}`;
  path = path.replace(/\/{2,}/g, '/');
  if (path.length > 1) path = path.replace(/\/+$/, '');
  return path.length > MAX_PATH_LENGTH ? null : path;
}

/** Whether `to` is a full URL rather than a path on this site. */
export function isExternal(to: string): boolean {
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(to);
}

/** Where to send a request: the target, keeping the request's query when the target has none. */
export function redirectLocation(to: string, search: string): string {
  if (!search || to.includes('?')) return to;
  const [base, hash] = to.split('#');
  return `${base}${search}${hash !== undefined ? `#${hash}` : ''}`;
}

/** Paths bots try on every site, never worth a redirect: kept out of the broken links. */
const NOISE = [
  /^\/sailor(\/|$)/,
  /^\/_app\//,
  /^\/\.well-known\//,
  /\/\.(git|env|svn|ht)/i,
  /\/wp-(admin|login|includes)(\/|\.|$)/i,
  /\/xmlrpc\.php$/i,
  /\.(php|asp|aspx|jsp|cgi|env|ini|sql|bak|log)$/i
];

export function isNoise(path: string): boolean {
  return NOISE.some((pattern) => pattern.test(path));
}
