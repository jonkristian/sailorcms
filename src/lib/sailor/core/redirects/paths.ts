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

/**
 * Paths bots try on every site, never worth a redirect: kept out of the
 * broken links. Old uploads (`/wp-content/uploads/…`, PDFs, images) are not
 * noise: a moved site's visitors still follow those. Checked against the
 * OWASP Core Rule Set's restricted-files list.
 */
const NOISE = [
  /^\/sailor(\/|$)/,
  /^\/_app\//,
  // Vite's dev server paths, and system files reached through the path
  /^\/@(fs|id|vite)\//,
  /^\/(proc|sys)\//,
  // Dotfiles and dot directories: .env, .git/config, .aws/credentials, .DS_Store
  /\/\./,
  /\/wp-(admin|login|includes|json)(\/|\.|$)/i,
  /\/wp-content\/(plugins|themes)\//i,
  /wp-config/i,
  /\/(cgi-bin|phpmyadmin|actuator|vendor|node_modules|__pycache__|nbproject|(web|meta)-inf)(\/|$)/i,
  // Config and secrets files: config.json, config.prod.xml, secrets.json, credentials.json
  /\/(config|secrets?|credentials)([._-][\w.-]*)?\.(json|xml|txt)$/i,
  // Project files: package.json, composer.lock, Dockerfile, go.mod, vite.config.js
  /\/(package|package-lock|npm-shrinkwrap|composer|bower|auth|s?ftp|ftp-sync|vercel)\.json$/i,
  /\/(dockerfile|go\.(mod|sum)|gruntfile\.js|gulpfile\.js|[\w-]+\.config\.[cm]?[jt]s)$/i,
  // Scripts, server config, logs, backups and dumps
  /\.(php\d?|phtml|asp|aspx|jsp|cgi|pl|py|rb|sh)$/i,
  /\.(env|ini|conf|cnf|cfg|config|ya?ml|toml|dist|lock|log|bak|old|orig|swp|save|backup)$/i,
  /\.(sql|db|sqlite\d?|dump|zip|rar|7z|tar|gz|tgz|bz2|xz)$/i
];

export function isNoise(path: string): boolean {
  return NOISE.some((pattern) => pattern.test(path));
}
