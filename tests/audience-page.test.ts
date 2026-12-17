import { describe, expect, it } from 'vitest';
import { anchorAttrs } from '../src/lib/sailor/core/content/anchors';
import {
  anchorFor,
  audienceBodyScript,
  audienceCss,
  audienceHeadScript,
  injectAudienceMarkup,
  swapAnchors
} from '../src/lib/sailor/core/content/audience-page';

const config = { options: [{ value: 'developers' }, { value: 'business' }], default: 'business' };

function element(anchor: string, audiences: string, id = '') {
  const attrs: Record<string, string> = { 'data-anchor': anchor, 'data-audiences': audiences };
  return { id, getAttribute: (name: string) => attrs[name] ?? null };
}

/** Runs an inline script against a stand-in document. */
function run(
  script: string,
  env: {
    search?: string;
    cookie?: string;
    side?: string | null;
    elements?: ReturnType<typeof element>[];
  }
) {
  const attrs: Record<string, string> = env.side ? { 'data-audience': env.side } : {};
  const document = {
    cookie: env.cookie ?? '',
    documentElement: {
      getAttribute: (name: string) => attrs[name] ?? null,
      setAttribute: (name: string, value: string) => (attrs[name] = value)
    },
    querySelectorAll: () => env.elements ?? []
  };
  new Function('document', 'location', script)(document, { search: env.search ?? '' });
  return { side: attrs['data-audience'] ?? null, cookie: document.cookie };
}

describe('audiences on the page', () => {
  it("gives the default side's block the plain id", () => {
    expect(anchorFor('features', 'business', 'business')).toBe('features');
    expect(anchorFor('features', 'developers', 'business')).toBe('features--developers');
    expect(anchorFor('features', null, 'business')).toBe('features');
    expect(anchorAttrs({ anchor: 'features', audiences: 'developers' }, 'business')).toEqual({
      id: 'features--developers',
      'data-anchor': 'features',
      'data-audiences': 'developers'
    });
  });

  it('leaves audiences out when the site has none', () => {
    expect(anchorAttrs({ anchor: 'features', audiences: 'developers' }, null)).toEqual({
      id: 'features'
    });
  });

  it('swaps ids so the visible side owns them', () => {
    const dev = element('features', 'developers', 'features--developers');
    const biz = element('features', 'business', 'features');
    swapAnchors({ querySelectorAll: () => [dev, biz] }, 'developers');
    expect([dev.id, biz.id]).toEqual(['features', 'features--business']);
  });

  it('hides the other sides with one rule each', () => {
    expect(audienceCss(['developers', 'business'])).toBe(
      'html[data-audience="developers"] [data-audiences]:not([data-audiences~="developers"]){display:none!important}' +
        'html[data-audience="business"] [data-audiences]:not([data-audiences~="business"]){display:none!important}'
    );
  });

  it('picks the side from ?for=, remembering it, or from the cookie', () => {
    const head = audienceHeadScript(['developers', 'business']);
    const shared = run(head, { search: '?for=developers', side: 'business' });
    expect(shared.side).toBe('developers');
    expect(shared.cookie).toContain('sailor_audience=developers');
    expect(run(head, { cookie: 'a=1; sailor_audience=developers', side: 'business' }).side).toBe(
      'developers'
    );
    expect(run(head, { search: '?for=nobody', side: 'business' }).side).toBe('business');
  });

  it('swaps ids in the body script the same way', () => {
    const dev = element('features', 'developers', 'features--developers');
    const biz = element('features', 'business', 'features');
    run(audienceBodyScript(), { side: 'developers', elements: [dev, biz] });
    expect([dev.id, biz.id]).toEqual(['features', 'features--business']);
  });

  it('adds the markup to the page, with the nonce', () => {
    const html = injectAudienceMarkup(
      '<html lang="en"><head></head><body></body></html>',
      config,
      'abc'
    );
    expect(html).toMatch(/^<html data-audience="business" lang="en">/);
    expect(html).toContain('<style nonce="abc">');
    expect(html.match(/<script nonce="abc">/g)).toHaveLength(2);
  });
});
