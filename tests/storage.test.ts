import { describe, expect, it } from 'vitest';
import {
  childTable,
  childTableParents,
  junctionTable,
  localesTable,
  mainTable,
  normalizeInput,
  ownedTables,
  storageKind,
  type EntityKind,
  type StoredField
} from '../src/lib/sailor/core/content/storage';
import { fieldConfigurations, schema } from './helpers/fixture';

const tableNames = new Set(
  Object.values(schema)
    .map((value: any) => value?.[Symbol.for('drizzle:Name')])
    .filter(Boolean)
);

/** Every table the storage module says a definition's fields live in. */
function tablesFor(kind: EntityKind, slug: string, definition: any): string[] {
  const out = [mainTable(kind, slug)];
  if (definition.localized) out.push(localesTable(kind, slug));
  const walk = (parent: string, fields: Record<string, StoredField>) => {
    for (const [name, field] of Object.entries(fields)) {
      const storage = storageKind(field);
      if (storage === 'array') {
        const table = childTable(parent, name);
        out.push(table);
        walk(table, field.items?.properties ?? {});
      } else if (storage === 'file') {
        out.push(childTable(parent, name));
      } else if (storage === 'junction' && parent === mainTable(kind, slug)) {
        out.push(junctionTable(slug, name, field));
      }
    }
  };
  walk(mainTable(kind, slug), definition.fields ?? {});
  return out;
}

describe('storage naming matches the generated schema', () => {
  const groups: [EntityKind, Record<string, any>][] = [
    ['collection', fieldConfigurations.collections],
    ['global', fieldConfigurations.globals],
    ['block', fieldConfigurations.blocks]
  ];
  for (const [kind, definitions] of groups) {
    for (const [slug, definition] of Object.entries(definitions)) {
      it(`${kind} ${slug}`, () => {
        for (const table of tablesFor(kind, slug, definition)) {
          expect(tableNames, table).toContain(table);
        }
      });
    }
  }
});

describe('storageKind', () => {
  it.each([
    [{ type: 'string' }, 'column'],
    [{ type: 'boolean' }, 'column'],
    [{ type: 'relation', relation: { type: 'one-to-many' } }, 'column'],
    [{ type: 'relation', relation: { type: 'many-to-many' } }, 'junction'],
    [{ type: 'array' }, 'array'],
    [{ type: 'file' }, 'file'],
    [{ type: 'tags' }, 'tags'],
    [{ type: 'reverse' }, 'reverse']
  ] as const)('%j is %s', (field, kind) => {
    expect(storageKind(field)).toBe(kind);
  });
});

describe('normalizeInput', () => {
  it('coerces booleans the way forms send them', () => {
    const field = { type: 'boolean' };
    expect([true, 'true', '1', 1].map((v) => normalizeInput(field, v))).toEqual([
      true,
      true,
      true,
      true
    ]);
    expect([false, 'false', '0', 0, '', null].map((v) => normalizeInput(field, v))).toEqual([
      false,
      false,
      false,
      false,
      false,
      false
    ]);
  });

  it('keeps 0 and turns an empty number into null', () => {
    const field = { type: 'number' };
    expect(normalizeInput(field, 0)).toBe(0);
    expect(normalizeInput(field, '12')).toBe(12);
    expect(normalizeInput(field, '')).toBeNull();
  });

  it('unwraps a single relation pick to its id', () => {
    const field = { type: 'relation', relation: { type: 'one-to-many' } };
    for (const raw of ['a', { id: 'a' }, ['a'], [{ id: 'a' }], '[{"id":"a"}]']) {
      expect(normalizeInput(field, raw)).toBe('a');
    }
    expect(normalizeInput(field, '')).toBeNull();
    expect(normalizeInput(field, [])).toBeNull();
  });

  it('turns many-to-many and file picks into id lists', () => {
    const m2m = { type: 'relation', relation: { type: 'many-to-many' } };
    expect(normalizeInput(m2m, [{ id: 'a' }, 'b', null])).toEqual(['a', 'b']);
    expect(normalizeInput(m2m, '["a","b"]')).toEqual(['a', 'b']);
    expect(normalizeInput({ type: 'file' }, 'f1')).toEqual(['f1']);
    expect(normalizeInput({ type: 'file' }, '')).toEqual([]);
  });

  it('parses serialized array rows and drops non-rows', () => {
    const field = { type: 'array' };
    expect(normalizeInput(field, '[{"id":"r1"}]')).toEqual([{ id: 'r1' }]);
    expect(normalizeInput(field, [{ id: 'r1' }, 'junk'])).toEqual([{ id: 'r1' }]);
  });

  it('leaves plain columns alone', () => {
    expect(normalizeInput({ type: 'string' }, 'hello')).toBe('hello');
    expect(normalizeInput(undefined, 'x')).toBe('x');
  });
});

describe('ownedTables', () => {
  it('lists the tables keyed on the Owner, SEO files included', () => {
    const guides = fieldConfigurations.collections.guides.fields;
    expect(ownedTables('collection', 'guides', guides)).toEqual(
      expect.arrayContaining([
        { table: 'collection_guides_cover', column: 'parent_id', storage: 'file' },
        { table: 'collection_guides_steps', column: 'collection_id', storage: 'array' },
        { table: 'junction_guides_related', column: 'collection_id', storage: 'junction' }
      ])
    );
    const articles = ownedTables(
      'collection',
      'articles',
      fieldConfigurations.collections.articles.fields
    );
    expect(articles.map((t) => t.table)).toContain('collection_articles_og_image');
    expect(articles.map((t) => t.table)).not.toContain('collection_articles_link_groups_links');
  });
});

describe('childTableParents', () => {
  it('finds parents from the definitions, not from name prefixes', () => {
    const image = { type: 'file' };
    const parents = childTableParents({
      blocks: {
        shot: {
          fields: {
            image,
            image_dark: image,
            stops: { type: 'array', items: { properties: { image, image_dark: image } } }
          }
        },
        shot_large: { fields: { image } }
      },
      collections: { posts: { fields: { title: { type: 'text' }, cover: image } } }
    });
    expect(Object.fromEntries(parents)).toEqual({
      block_shot_image: 'block_shot',
      block_shot_image_dark: 'block_shot',
      block_shot_stops: 'block_shot',
      block_shot_stops_image: 'block_shot_stops',
      block_shot_stops_image_dark: 'block_shot_stops',
      block_shot_large_image: 'block_shot_large',
      collection_posts_cover: 'collection_posts'
    });
    expect(parents.has('block_shot_large')).toBe(false);
  });

  it('covers nested arrays in the fixture project', async () => {
    const { fieldConfigurations } = await import('./helpers/fixture');
    const parents = childTableParents(fieldConfigurations as never);
    expect(parents.get('block_cards_cards_image')).toBe('block_cards_cards');
    expect(parents.get('block_cards_cards_links')).toBe('block_cards_cards');
    expect(parents.get('block_cards_cards')).toBe('block_cards');
  });
});
