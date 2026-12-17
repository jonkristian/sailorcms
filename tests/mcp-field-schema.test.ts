import { describe, expect, it } from 'vitest';
import { fieldToJsonSchema, objectSchema } from '../src/lib/sailor/core/mcp/field-schema';

describe('fieldToJsonSchema', () => {
  it('maps scalar fields', () => {
    expect(fieldToJsonSchema({ type: 'number', label: 'Price' })).toEqual({
      type: 'number',
      title: 'Price'
    });
    expect(fieldToJsonSchema({ type: 'boolean' })).toEqual({ type: 'boolean' });
    expect(fieldToJsonSchema({ type: 'wysiwyg', description: 'Body' })).toEqual({
      type: 'string',
      description: 'Body. HTML'
    });
    expect(
      fieldToJsonSchema({
        type: 'select',
        options: [
          { label: 'A', value: 'a' },
          { label: 'B', value: 'b' }
        ]
      })
    ).toEqual({ type: 'string', enum: ['a', 'b'] });
  });

  it('maps relations by their storage', () => {
    const single = fieldToJsonSchema({
      type: 'relation',
      relation: { type: 'one-to-many', targetCollection: 'posts' }
    });
    expect(single.type).toEqual(['string', 'null']);
    expect(single.description).toContain('"posts" collection');

    const many = fieldToJsonSchema({
      type: 'relation',
      relation: { type: 'many-to-many', targetGlobal: 'categories' }
    });
    expect(many.type).toBe('array');
    expect(many.description).toContain('"categories" global');
  });

  type Use = { type: string; properties?: Record<string, { description?: string }> };
  type FileSchema = { type?: string; anyOf: Use[]; items: { anyOf: Use[] } };

  it('maps single and multiple files, as ids or uses with settings', () => {
    const single = fieldToJsonSchema({ type: 'file' }) as FileSchema;
    expect(single.anyOf.map((s) => s.type)).toEqual(['string', 'object']);
    expect(single.anyOf[1].properties).not.toHaveProperty('crop');
    const many = fieldToJsonSchema({ type: 'file', items: { multiple: true } }) as FileSchema;
    expect(many.type).toBe('array');
    expect(many.items.anyOf[1].properties).toHaveProperty('alt_override');
  });

  it('offers a crop where the field takes one, naming a locked ratio', () => {
    const schema = fieldToJsonSchema({
      type: 'file',
      items: { fileType: 'image', crop: { aspectRatio: 16 / 9 } }
    }) as FileSchema;
    expect(schema.anyOf[1].properties?.crop.description).toContain('1.778');
  });

  it('maps array rows as objects with an id', () => {
    const schema = fieldToJsonSchema({
      type: 'array',
      items: { type: 'object', properties: { label: { type: 'string', required: true } } }
    });
    expect(schema.items).toEqual({
      type: 'object',
      properties: { id: { type: 'string' }, label: { type: 'string' } },
      required: ['label']
    });
  });
});

describe('objectSchema', () => {
  it('leaves out fields the server fills in and lists required ones', () => {
    expect(
      objectSchema({
        title: { type: 'string', required: true },
        sort: { type: 'number' },
        author: { type: 'string' },
        body: { type: 'wysiwyg' }
      })
    ).toEqual({
      type: 'object',
      properties: { title: { type: 'string' }, body: { type: 'string', description: 'HTML' } },
      required: ['title']
    });
  });
});
