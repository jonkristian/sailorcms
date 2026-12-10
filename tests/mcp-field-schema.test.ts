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

  it('maps single and multiple files', () => {
    expect(fieldToJsonSchema({ type: 'file' }).type).toBe('string');
    expect(fieldToJsonSchema({ type: 'file', items: { multiple: true } }).type).toBe('array');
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
