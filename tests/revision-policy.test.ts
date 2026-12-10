import { describe, expect, it } from 'vitest';
import {
  DEFAULT_REVISION_KEEP,
  revisionsKeep
} from '../src/lib/sailor/core/content/revision-policy';

describe('revisionsKeep', () => {
  it('keeps revisions of collections unless turned off', () => {
    expect(revisionsKeep('collection', undefined)).toBe(DEFAULT_REVISION_KEEP);
    expect(revisionsKeep('collection', true)).toBe(DEFAULT_REVISION_KEEP);
    expect(revisionsKeep('collection', false)).toBeNull();
  });

  it('keeps revisions of globals only when set', () => {
    expect(revisionsKeep('global', undefined)).toBeNull();
    expect(revisionsKeep('global', true)).toBe(DEFAULT_REVISION_KEEP);
  });

  it('takes a custom cap and ignores a bad one', () => {
    expect(revisionsKeep('collection', { keep: 200 })).toBe(200);
    expect(revisionsKeep('global', { keep: 7.9 })).toBe(7);
    expect(revisionsKeep('collection', { keep: 0 })).toBeNull();
  });
});
