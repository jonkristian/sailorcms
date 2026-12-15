import { describe, expect, it } from 'vitest';
import {
  isExternal,
  isNoise,
  normalizePath,
  redirectLocation
} from '../src/lib/sailor/core/redirects/paths';

describe('normalizePath', () => {
  it('stores one form of a path', () => {
    expect(normalizePath('/blog/post/')).toBe('/blog/post');
    expect(normalizePath('blog//post?x=1#top')).toBe('/blog/post');
    expect(normalizePath('/')).toBe('/');
    expect(normalizePath('/%C3%A6rlig')).toBe('/ærlig');
    expect(normalizePath('https://old.example.com/a/b/?q')).toBe('/a/b');
  });

  it('refuses what is not a path', () => {
    expect(normalizePath('  ')).toBeNull();
    expect(normalizePath('/' + 'a'.repeat(600))).toBeNull();
  });
});

describe('redirectLocation', () => {
  it('keeps the query unless the target has one', () => {
    expect(redirectLocation('/new', '?utm=x')).toBe('/new?utm=x');
    expect(redirectLocation('/new#top', '?utm=x')).toBe('/new?utm=x#top');
    expect(redirectLocation('/new?a=1', '?utm=x')).toBe('/new?a=1');
    expect(redirectLocation('/new', '')).toBe('/new');
  });
});

describe('isExternal', () => {
  it('tells URLs from paths', () => {
    expect(isExternal('https://example.com/x')).toBe(true);
    expect(isExternal('/x')).toBe(false);
  });
});

describe('isNoise', () => {
  it('keeps bot probes out of broken links', () => {
    for (const path of [
      '/wp-login.php',
      '/wp-admin/x',
      '/.env',
      '/x/.git/config',
      '/sailor/x',
      '/.aws/credentials',
      '/.DS_Store',
      '/wp-content/plugins/x/readme.txt',
      '/actuator/health',
      '/config/database.yml',
      '/backup.zip',
      '/db.sql.gz',
      '/site.tar.gz',
      '/info.php7',
      '/wp-config.php.bak',
      '/config.prod.json',
      '/api/secrets.json',
      '/package-lock.json',
      '/Dockerfile',
      '/webpack.config.js',
      '/WEB-INF/web.xml',
      '/proc/self/environ',
      '/@fs/etc/passwd',
      '/settings.py'
    ]) {
      expect(isNoise(path)).toBe(true);
    }
  });

  it('keeps real pages and old uploads', () => {
    for (const path of [
      '/blog/old',
      '/wp-content/uploads/2020/01/a.jpg',
      '/om-oss',
      '/files/brochure.pdf',
      '/config',
      '/blog/vendors',
      '/sitemap.xml',
      '/feed.json',
      '/blog/config-guide',
      '/products/system'
    ]) {
      expect(isNoise(path)).toBe(false);
    }
  });
});
