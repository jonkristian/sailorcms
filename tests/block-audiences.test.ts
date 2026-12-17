import { describe, expect, it } from 'vitest';
import {
  audiencesOf,
  audiencesValue,
  shownTo,
  visibleBlocks
} from '../src/lib/sailor/core/content/audiences';
import { anchorAttrs } from '../src/lib/sailor/core/content/anchors';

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
    expect(anchorAttrs({ audiences: 'developers business' }, 'business')).toEqual({
      'data-audiences': 'developers business'
    });
    expect(anchorAttrs({ audiences: null }, 'business')).toEqual({});
  });

  it('keeps the blocks and groups a side sees, with their audiences cleared', () => {
    const tree = [
      { id: 'a', audiences: null },
      { id: 'b', audiences: 'developers' },
      {
        id: 'g',
        _type: 'group',
        audiences: 'business',
        blocks: [
          { id: 'c', audiences: null },
          { id: 'd', audiences: 'developers' }
        ]
      },
      { id: 'h', _type: 'group', audiences: null, blocks: [{ id: 'e', audiences: 'business' }] }
    ];
    expect(visibleBlocks(tree, 'business')).toEqual([
      { id: 'a', audiences: null },
      { id: 'g', _type: 'group', audiences: null, blocks: [{ id: 'c', audiences: null }] },
      { id: 'h', _type: 'group', audiences: null, blocks: [{ id: 'e', audiences: null }] }
    ]);
    expect(visibleBlocks(tree, 'developers').map((n) => n.id)).toEqual(['a', 'b', 'h']);
  });
});
