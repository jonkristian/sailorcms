import { describe, expect, it } from 'vitest';
import {
  numberAffinity,
  prepareCandidates,
  suggest
} from '../src/lib/sailor/core/redirects/suggest';

const candidates = prepareCandidates([
  { path: '/', title: 'Home' },
  { path: '/about-us', title: 'About us' },
  { path: '/blog/winter-hours', title: 'Winter hours' },
  { path: '/no/blog/winter-hours', title: 'Vinteråpent' },
  { path: '/shop/deck-board-40', title: 'Deck board 40' },
  { path: '/shop/deck-board-50', title: 'Deck board 50' }
]);

describe('suggest', () => {
  it('finds the page with the same last segment, nearest first', () => {
    expect(suggest('/news/winter-hours', candidates)).toEqual({
      to: '/blog/winter-hours',
      title: 'Winter hours',
      confidence: 'exact'
    });
    expect(suggest('/no/nyheter/winter-hours', candidates)?.to).toBe('/no/blog/winter-hours');
  });

  it('falls back to the slug that reads most alike', () => {
    const near = suggest('/about', candidates);
    expect(near?.to).toBe('/about-us');
    expect(near?.confidence).toBe('fuzzy');
  });

  it('lets matching numbers decide between near-identical slugs', () => {
    expect(suggest('/products/deck-boards-50', candidates)?.to).toBe('/shop/deck-board-50');
  });

  it('suggests nothing for the root or a path unlike any page', () => {
    expect(suggest('/', candidates)).toBeNull();
    expect(suggest('/qqzzxx', candidates)).toBeNull();
  });
});

describe('numberAffinity', () => {
  it('rewards matching numbers and penalises different ones', () => {
    expect(numberAffinity(new Set(['40']), new Set(['40']))).toBeGreaterThan(1);
    expect(numberAffinity(new Set(['40']), new Set(['50']))).toBeLessThan(1);
    expect(numberAffinity(new Set(), new Set(['50']))).toBe(1);
  });
});
