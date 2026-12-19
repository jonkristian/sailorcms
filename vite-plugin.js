// `sailorcms/vite`: everything Sailor needs from a consumer's Vite config, so
// vite.config.ts only has to list `sailor()` before `sveltekit({...})`.
import fs from 'node:fs';
import path from 'node:path';

/**
 * Package subpaths imported as `sailorcms/<subpath>/...`, and where they live
 * inside the package. Mirrors the `exports` map, but the map can't add file
 * extensions, and sailor's own imports leave them off.
 */
export const SAILOR_SUBPATHS = [
  ['components/sailor', 'src/lib/components/sailor'],
  ['components/ui', 'src/lib/components/ui'],
  ['composables', 'src/lib/sailor/composables'],
  ['core', 'src/lib/sailor/core'],
  ['remote', 'src/lib/sailor/remote'],
  ['scripts', 'src/lib/sailor/scripts'],
  ['assets', 'src/lib/sailor/assets'],
  ['utils', 'src/lib/sailor/utils'],
  ['styles', 'src/lib/sailor/styles']
];

/** @param {string} root */
function isSailorItself(root) {
  try {
    return (
      JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).name === 'sailorcms'
    );
  } catch {
    return false;
  }
}

/** @param {string} pkg */
function sailorVersion(pkg) {
  try {
    return JSON.parse(fs.readFileSync(path.join(pkg, 'package.json'), 'utf8')).version ?? '';
  } catch {
    return '';
  }
}

/**
 * tw-animate-css only exports its CSS under the `style` condition, which
 * Vite 8's SSR build ignores when resolving it from sailor.css. Point the
 * bare import at the file so no resolver needs the exports map.
 * @param {string[]} dirs
 */
function twAnimateAlias(dirs) {
  for (const dir of dirs) {
    const file = path.join(dir, 'node_modules', 'tw-animate-css', 'dist', 'tw-animate.css');
    if (fs.existsSync(file)) return [{ find: /^tw-animate-css$/, replacement: file }];
  }
  return [];
}

/** Imports Vite's own handling covers, or that never reach the browser. */
const NOT_PREBUNDLED = /^(?:sailorcms|svelte|@sveltejs\/kit|\$|node:|#)/;

/** Plain modules under src/lib that run in the browser, besides components/. */
const CLIENT_MODULES = [
  path.join('sailor', 'core', 'editor') + path.sep,
  path.join('sailor', 'core', 'ui') + path.sep,
  path.join('sailor', 'core', 'auth.ts'),
  path.join('sailor', 'utils', 'shadcn.ts')
];

/**
 * Whether a file under src/lib runs in the browser: components and rune
 * modules, everything under components/, and CLIENT_MODULES. Other plain
 * modules also import server-only packages, which can't be bundled for it.
 * @param {string} file
 */
const clientSide = (file) =>
  file.endsWith('.svelte') ||
  file.endsWith('.svelte.ts') ||
  (/\.[jt]s$/.test(file) &&
    [`components${path.sep}`, ...CLIENT_MODULES].some((prefix) => file.startsWith(prefix)));

/**
 * What the admin's browser code imports from other packages, as
 * `sailorcms > <id>` for `optimizeDeps.include`. Sailor itself is excluded
 * from prebundling, so Vite's startup scan never sees these; left to be found
 * as screens are opened, each one re-bundles and reloads the page. Also reads
 * the project's generated icons, which sailor's code reaches through `$sailor`.
 * What the project's own copy of the admin routes imports is left out: Vite's
 * scan finds that under its plain name, and listing it again bundles it twice.
 * @param {string} pkg
 * @param {string} root
 */
function adminClientDeps(pkg, root) {
  const ids = new Set();
  const own = new Set();
  const imports = /^\s*import\s+(?!type\s)(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/gm;
  /** @param {string} file @param {Set<string>} [into] */
  const read = (file, into = ids) => {
    try {
      for (const [, id] of fs.readFileSync(file, 'utf8').matchAll(imports)) {
        if (!id.startsWith('.') && !NOT_PREBUNDLED.test(id)) into.add(id);
      }
    } catch {
      // Not there (yet): nothing to add
    }
  };
  const src = path.join(pkg, 'src', 'lib');
  let files = [];
  try {
    files = fs.readdirSync(src, { recursive: true, encoding: 'utf8' });
  } catch {
    return [];
  }
  for (const file of files) if (clientSide(file)) read(path.join(src, file));
  read(path.join(root, 'src', 'lib', 'sailor', 'generated', 'icons.ts'));
  const routes = path.join(root, 'src', 'routes', 'sailor');
  try {
    for (const file of fs.readdirSync(routes, { recursive: true, encoding: 'utf8' })) {
      if (/\.(svelte|[jt]s)$/.test(file)) read(path.join(routes, file), own);
    }
  } catch {
    // No admin routes in the project (yet)
  }
  return [...ids]
    .filter((id) => !own.has(id))
    .sort()
    .map((id) => `sailorcms > ${id}`);
}

/**
 * @returns {import('vite').PluginOption[]}
 */
export function sailor() {
  let consumer = false;
  return [
    // Admin i18n: compiles src/lib/sailor/i18n/messages into the runtime the
    // admin imports. A consumer's own Paraglide instance (separate project
    // and outdir) can sit next to it: the admin keeps its language in its own
    // cookie, so it never steers the site's messages.
    // Loaded lazily so the CLI can import this module before dependencies
    // are installed (Vite accepts a promised plugin).
    import('@inlang/paraglide-js').then(({ paraglideVitePlugin }) =>
      paraglideVitePlugin({
        project: './src/lib/sailor/project.inlang',
        outdir: './src/lib/sailor/i18n/paraglide',
        // Served by Vite, not written as a file per message: editing a message
        // doesn't rewrite thousands of files mid-session, and builds still
        // tree-shake per message (Paraglide's recommendation for Vite)
        outputStructure: 'virtual-modules',
        cookieName: 'SAILOR_ADMIN_LOCALE',
        // Without the cookie (a visitor who never signed in), the browser's
        // languages, as the server picks from Accept-Language
        strategy: ['cookie', 'preferredLanguage', 'globalVariable', 'baseLocale']
      })
    ),
    {
      name: 'sailorcms',
      /** @param {import('vite').UserConfig} config */
      config(config) {
        const root = path.resolve(config.root ?? process.cwd());
        const self = isSailorItself(root);
        consumer = !self;
        const pkg = self ? root : path.join(root, 'node_modules', 'sailorcms');
        // The installed Sailor's own version, not the site's, for the admin to show
        const define = { __SAILOR_VERSION__: JSON.stringify(sailorVersion(pkg)) };

        // `$sailor` is always the app's own src/lib/sailor: generated schema,
        // templates and i18n are per-project, and sailor's package code
        // imports them through this alias.
        const alias = [
          { find: '$sailor', replacement: path.join(root, 'src/lib/sailor') },
          ...twAnimateAlias([root, pkg]),
          ...SAILOR_SUBPATHS.map(([sub, dir]) => ({
            find: `sailorcms/${sub}`,
            replacement: path.join(pkg, dir)
          }))
        ];
        if (self) return { define, resolve: { alias } };

        return {
          define,
          resolve: {
            alias,
            // One kit and svelte instance for app and sailor code, or a
            // `redirect()` thrown in sailor's hooks fails kit's instanceof
            // check and 500s instead of redirecting.
            dedupe: ['@sveltejs/kit', 'svelte']
          },
          // Sailor ships source, so SSR must transform it (aliases, .svelte.ts).
          ssr: { noExternal: ['sailorcms'] },
          // Vite skips node_modules when watching. Sailor installed with `file:` or linked
          // changes under it, so watch it, or edits never reach the dev server.
          server: { watch: { ignored: ['!**/node_modules/sailorcms/**'] } },
          optimizeDeps: {
            // esbuild prebundling knows neither the aliases nor rune files.
            exclude: ['sailorcms'],
            // What the admin imports, so opening a screen doesn't re-bundle
            // and reload, and a CJS-only transitive the scan can't see
            include: ['style-to-object', ...adminClientDeps(pkg, root)]
          }
        };
      },
      /**
       * Vite serves files under node_modules as fixed dependencies the browser may cache for a
       * year. Sailor in node_modules is often linked to a checkout that changes, and a stale
       * cached module then disagrees with the server's render. In dev, make the browser check.
       * @param {import('vite').ViteDevServer} server
       */
      configureServer(server) {
        if (!consumer) return;
        server.middlewares.use((req, res, next) => {
          if (req.url?.includes('/node_modules/sailorcms/')) {
            const setHeader = res.setHeader.bind(res);
            res.setHeader = (name, value) =>
              setHeader(name, name.toLowerCase() === 'cache-control' ? 'no-cache' : value);
          }
          next();
        });
      }
    }
  ];
}
