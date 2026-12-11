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

describe('a catalogue', () => {
  const catalogue = prepareCandidates([
    { path: '/produkter', title: 'Produkter' },
    { path: '/produkter/etikettmaskiner', title: 'Etikettmaskiner' },
    { path: '/produkter/etikettmaskiner/rundtometikettering', title: 'Rundtometikettering' },
    { path: '/produkter/fyllemaskiner', title: 'Fyllemaskiner' },
    { path: '/produkter/korkemaskiner', title: 'Korkemaskiner' },
    { path: '/produkter/vaskemaskiner', title: 'Vaskemaskiner' },
    { path: '/produkt/kartonglukker-og-tapemaskin', title: 'Kartonglukker og tapemaskin' },
    { path: '/produkt/r1000-r1500', title: 'R1000 / R1500' },
    { path: '/bruktutstyr', title: 'Brukt utstyr' },
    { path: '/om-oss', title: 'Om oss' }
  ]);

  it('weighs words many slugs share less than the rest', () => {
    expect(suggest('/produkter/kartong-og-handtering/tapemaskiner', catalogue)?.to).toBe(
      '/produkt/kartonglukker-og-tapemaskin'
    );
  });

  it("isn't sure of a page that names another model too", () => {
    const found = suggest('/r1000-foils', catalogue);
    expect(found?.to).toBe('/produkt/r1000-r1500');
    expect(found?.confidence).toBe('fuzzy');
  });

  it('matches a word joined in one slug and hyphenated in the other', () => {
    expect(suggest('/brukt-utstyr', catalogue)?.to).toBe('/bruktutstyr');
  });

  it('sends an old slug to the page whose whole slug starts it', () => {
    expect(suggest('/om-oss-og-vare-etikettmaskiner-etikettskrivere', catalogue)).toMatchObject({
      to: '/om-oss',
      confidence: 'strong'
    });
  });

  it('follows a parent that was redirected or given a suggestion', () => {
    const withMoved = prepareCandidates(
      [{ path: '/produkter/printere/blekkstraleskrivere-inkjet', title: 'Blekkstråleskrivere' }],
      new Map([
        [
          '/produkter/etikettskrivere/blekkstraleskrivere',
          { to: '/produkter/printere/blekkstraleskrivere-inkjet', title: 'Blekkstråleskrivere' }
        ]
      ])
    );
    expect(
      suggest('/produkter/etikettskrivere/blekkstraleskrivere/micron-mchp1', withMoved)
    ).toMatchObject({ to: '/produkter/printere/blekkstraleskrivere-inkjet', confidence: 'fuzzy' });
  });

  it('falls back to the nearest parent still live, but not a bare section', () => {
    expect(
      suggest('/produkter/etikettmaskiner/rundtometikettering/pro-515-qq', catalogue)
    ).toMatchObject({ to: '/produkter/etikettmaskiner/rundtometikettering', confidence: 'fuzzy' });
    expect(suggest('/produkter/zzqqxx', catalogue)).toBeNull();
  });
});

describe('numberAffinity', () => {
  it('rewards matching numbers and penalises different ones', () => {
    expect(numberAffinity(new Set(['40']), new Set(['40']))).toBeGreaterThan(1);
    expect(numberAffinity(new Set(['40']), new Set(['50']))).toBeLessThan(1);
    expect(numberAffinity(new Set(), new Set(['50']))).toBe(1);
  });
});
