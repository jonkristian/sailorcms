import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'fs-extra';
import os from 'node:os';
import path from 'node:path';
import { ensureGitignore, pruneNested } from '../cli/utils.js';

let root: string;

async function pkg(dir: string, manifest: Record<string, unknown>) {
  await fs.outputJson(path.join(root, 'node_modules', dir, 'package.json'), manifest);
}
const exists = (dir: string) => fs.pathExists(path.join(root, 'node_modules', dir));

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'sailor-prune-'));
});
afterEach(async () => {
  await fs.remove(root);
});

describe('pruneNested: svelte', () => {
  beforeEach(async () => {
    await pkg('svelte', {
      version: '5.60.0',
      dependencies: { acorn: '^8.12.1', '@jridgewell/sourcemap-codec': '^1.6.0' }
    });
  });

  it('keeps a nested package the hoisted copy is too old for (webfocus)', async () => {
    await pkg('@jridgewell/sourcemap-codec', { version: '1.5.5' });
    await pkg('svelte/node_modules/@jridgewell/sourcemap-codec', { version: '1.6.0' });
    expect(await pruneNested(root, 'svelte')).toEqual([]);
    expect(await exists('svelte/node_modules/@jridgewell/sourcemap-codec')).toBe(true);
  });

  it('removes a duplicate acorn the hoisted copy can stand in for, and the empty folder', async () => {
    await pkg('acorn', { version: '8.15.0' });
    await pkg('svelte/node_modules/acorn', { version: '8.15.0' });
    expect(await pruneNested(root, 'svelte')).toEqual(['acorn']);
    expect(await exists('svelte/node_modules')).toBe(false);
  });

  it('only reports in a dry run', async () => {
    await pkg('acorn', { version: '8.16.0' });
    await pkg('svelte/node_modules/acorn', { version: '8.15.0' });
    expect(await pruneNested(root, 'svelte', { dryRun: true })).toEqual(['acorn']);
    expect(await exists('svelte/node_modules/acorn')).toBe(true);
  });

  it('keeps a nested package with no hoisted copy', async () => {
    await pkg('svelte/node_modules/acorn', { version: '8.15.0' });
    expect(await pruneNested(root, 'svelte')).toEqual([]);
  });
});

describe('pruneNested: sailorcms', () => {
  beforeEach(async () => {
    await pkg('sailorcms', {
      version: '2.6.1',
      dependencies: { 'fs-extra': '^11.3.0' },
      peerDependencies: { '@sveltejs/kit': '^3.0.0' },
      devDependencies: { '@sveltejs/kit': '^3.5.0', vitest: '^5.1.0' }
    });
  });

  it('drops peers and dev dependencies, keeps a dependency the top level is too old for', async () => {
    await pkg('@sveltejs/kit', { version: '3.4.0' });
    await pkg('vitest', { version: '4.0.0' });
    await pkg('fs-extra', { version: '10.0.0' });
    await pkg('sailorcms/node_modules/@sveltejs/kit', { version: '3.5.0' });
    await pkg('sailorcms/node_modules/vitest', { version: '5.1.2' });
    await pkg('sailorcms/node_modules/fs-extra', { version: '11.3.0' });
    expect((await pruneNested(root, 'sailorcms')).sort()).toEqual(['@sveltejs/kit', 'vitest']);
    expect(await exists('sailorcms/node_modules/fs-extra')).toBe(true);
  });
});

describe('ensureGitignore', () => {
  const file = () => path.join(root, '.gitignore');

  it('adds the whole section to a project without one', async () => {
    await fs.writeFile(file(), 'node_modules\n');
    await ensureGitignore(root);
    const text = await fs.readFile(file(), 'utf8');
    expect(text).toContain('node_modules\n\n# Sailor CMS\nstatic/cache/');
    expect(text).toContain('*.sqlite.backup-*');
  });

  it('tops up an older section in place', async () => {
    await fs.writeFile(file(), '# Sailor CMS\n*.sqlite\n\n# Other\ndist/\n');
    await ensureGitignore(root);
    const text = await fs.readFile(file(), 'utf8');
    expect(text.startsWith('# Sailor CMS\n*.sqlite\nstatic/cache/')).toBe(true);
    expect(text).toContain('*.sqlite.backup-*\n\n# Other\ndist/\n');
  });

  it('leaves a complete section alone', async () => {
    await ensureGitignore(root);
    const before = await fs.readFile(file(), 'utf8');
    await ensureGitignore(root);
    expect(await fs.readFile(file(), 'utf8')).toBe(before);
  });
});
