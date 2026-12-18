import { describe, expect, it } from 'vitest';
import { isAdminPath } from '../src/lib/sailor/core/utils/admin-path';

describe('isAdminPath', () => {
  it('matches the admin and everything under it', () => {
    for (const p of ['/sailor', '/sailor/', '/sailor/collections/posts', '/sailor/auth/login']) {
      expect(isAdminPath(p)).toBe(true);
    }
  });

  it('leaves site paths that only start with the same letters', () => {
    for (const p of ['/sailorcms', '/sailor-cms', '/sailors/crew', '/', '/blog/sailor']) {
      expect(isAdminPath(p)).toBe(false);
    }
  });
});
