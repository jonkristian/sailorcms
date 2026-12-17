import { describe, expect, it } from 'vitest';
import { effectiveFields } from '../src/lib/sailor/core/content/effective-fields';

describe('effectiveFields', () => {
  it('adjusts a redeclared core field instead of replacing it', () => {
    const fields = effectiveFields('global', {
      dataType: 'repeatable',
      fields: { title: { label: 'Question', position: 'main' } }
    });
    expect(fields.title).toMatchObject({
      type: 'string',
      required: true,
      core: true,
      label: 'Question'
    });
  });

  it('applies an override block the same way', () => {
    const fields = effectiveFields('collection', {
      fields: { slug: { override: { required: false }, label: 'Path' } }
    });
    expect(fields.slug).toMatchObject({ type: 'string', required: false, label: 'Path' });
  });

  it('adds SEO fields to collections and repeatable globals with options.seo', () => {
    expect(effectiveFields('collection', { options: { seo: true } })).toHaveProperty('og_image');
    expect(effectiveFields('collection', {})).not.toHaveProperty('meta_title');
    expect(
      effectiveFields('global', { dataType: 'repeatable', options: { seo: true } })
    ).toHaveProperty('meta_title');
    expect(
      effectiveFields('global', { dataType: 'relational', options: { seo: true } })
    ).not.toHaveProperty('meta_title');
  });

  it('gives flat globals only last_modified_by', () => {
    const fields = effectiveFields('global', {
      dataType: 'flat',
      fields: { email: { type: 'string' } }
    });
    expect(Object.keys(fields)).toEqual(['last_modified_by', 'email']);
  });

  it('gives blocks their title, sort, anchor and audiences', () => {
    const fields = effectiveFields('block', { fields: { heading: { type: 'string' } } });
    expect(Object.keys(fields)).toEqual(['title', 'sort', 'anchor', 'audiences', 'heading']);
  });
});
