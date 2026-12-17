import { describe, expect, it } from 'vitest';
import { audiencesOf, audiencesValue, shownTo } from '../src/lib/sailor/core/content/audiences';
import { blockAttrs } from '../src/lib/sailor/core/content/anchors';

describe('block audiences', () => {
  it('reads stored audiences and lists as a list', () => {
    expect(audiencesOf('developers business')).toEqual(['developers', 'business']);
    expect(audiencesOf(['business', 'business'])).toEqual(['business']);
    expect(audiencesOf('a, b')).toEqual(['a', 'b']);
    expect(audiencesOf(null)).toEqual([]);
  });

  it('stores them separated by spaces, or null for everyone', () => {
    expect(audiencesValue(['developers', 'business'])).toBe('developers business');
    expect(audiencesValue([])).toBeNull();
    expect(audiencesValue('')).toBeNull();
  });

  it('shows a block to everyone when it has none', () => {
    expect(shownTo(null, 'business')).toBe(true);
    expect(shownTo('developers', 'business')).toBe(false);
    expect(shownTo('developers business', 'business')).toBe(true);
    expect(shownTo('developers', null)).toBe(false);
  });

  it('puts them on the block as data-audiences', () => {
    expect(blockAttrs({ anchor: 'features', audiences: 'developers' })).toEqual({
      id: 'features',
      'data-audiences': 'developers'
    });
    expect(blockAttrs({ audiences: null })).toEqual({});
  });
});
