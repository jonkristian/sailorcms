import { describe, expect, it } from 'vitest';
import {
  modelCodes,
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

describe('model codes', () => {
  const machines = prepareCandidates([
    { path: '/produkt/pl-501', title: 'PL-501' },
    { path: '/produkt/is-2000c', title: 'IS-2000C' },
    { path: '/produkt/is-2000f-induksjonsforsegler', title: 'IS-2000F' },
    { path: '/produkt/sl-77', title: 'SL-77' },
    { path: '/produkt/elf-50', title: 'ELF 50' },
    { path: '/produkt/elf-50-xl', title: 'ELF 50 XL' }
  ]);

  it('reads short prefixes joined to numbers', () => {
    expect([...modelCodes('pl-501-wrap-around')]).toEqual(['pl501']);
    expect([...modelCodes('is-2000f-sealer')]).toEqual(['is2000f']);
    expect([...modelCodes('deck-board-50')]).toEqual([]);
  });

  it('sends an old slug to the page naming the same model', () => {
    expect(suggest('/pl-501-wrap-around-labeling-machine', machines)).toEqual({
      to: '/produkt/pl-501',
      title: 'PL-501',
      confidence: 'strong'
    });
    expect(suggest('/is-2000f-induction-sealer', machines)?.to).toBe(
      '/produkt/is-2000f-induksjonsforsegler'
    );
  });

  it('prefers the page whose slug starts the old one', () => {
    const found = suggest('/elf-50-wrap-around-labeling-machine-2', machines);
    expect(found?.to).toBe('/produkt/elf-50');
    expect(found?.confidence).toBe('strong');
  });

  it('never suggests a different model', () => {
    expect(suggest('/sl-301', machines)).toBeNull();
  });
});

describe('numberAffinity', () => {
  it('rewards matching numbers and penalises different ones', () => {
    expect(numberAffinity(new Set(['40']), new Set(['40']))).toBeGreaterThan(1);
    expect(numberAffinity(new Set(['40']), new Set(['50']))).toBeLessThan(1);
    expect(numberAffinity(new Set(), new Set(['50']))).toBe(1);
  });
});
