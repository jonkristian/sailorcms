import { describe, expect, it } from 'vitest';
import { anchorAttrs, anchorId } from '../src/lib/sailor/core/content/anchors';

describe('block anchors', () => {
  it('tidies an anchor into an element id', () => {
    expect(anchorId('#Opening hours')).toBe('opening-hours');
    expect(anchorId('Kontakt oss på bryggå')).toBe('kontakt-oss-pa-brygga');
    expect(anchorId('')).toBe('');
    expect(anchorId(null)).toBe('');
  });

  it('gives a block its id only when an anchor is set', () => {
    expect(anchorAttrs({ anchor: 'contact' })).toEqual({ id: 'contact' });
    expect(anchorAttrs({ anchor: null })).toEqual({});
    expect(anchorAttrs(undefined)).toEqual({});
  });
});
