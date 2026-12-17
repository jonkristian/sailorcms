import { beforeEach, describe, expect, it } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import { createSaveModule, type SaveInput } from '../src/lib/sailor/core/content/save';
import {
  createFixtureDb,
  fieldConfigurations,
  forwardRelations,
  schema,
  type FixtureDb
} from './helpers/fixture';

const user = { id: 'user-1' };

let db: FixtureDb;
let save: ReturnType<typeof createSaveModule>;

beforeEach(async () => {
  db = await createFixtureDb();
  save = createSaveModule({
    db,
    schema: schema as never,
    definitions: fieldConfigurations as never,
    relations: forwardRelations as never,
    defaultLocale: () => 'en'
  });
});

const collection = (slug: string, rest: Partial<SaveInput>): SaveInput => ({
  kind: 'collection',
  slug,
  data: {},
  user,
  ...rest
});

async function ok(input: SaveInput) {
  const result = await save.saveEntity(input);
  if (!result.success) throw new Error(result.error);
  return result;
}

const article = (data: Record<string, unknown> = {}) =>
  collection('articles', {
    id: 'a1',
    data: { title: 'Hello', slug: 'hello', status: 'draft', ...data }
  });

describe('collections', () => {
  it('saves columns, relations, files, tags and nested arrays', async () => {
    await db.insert(schema.global_topics).values([
      { id: 't1', title: 'T1', status: 'published' },
      { id: 't2', title: 'T2', status: 'published' }
    ]);
    await ok(
      article({
        readingTime: '',
        section: [{ id: 't1' }],
        categories: [{ id: 't2' }, 't1'],
        og_image: [{ id: 'og' }],
        gallery: ['g1', 'g2'],
        tags: ['News'],
        linkGroups: [{ id: 'lg1', label: 'Docs', icon: 'i1', links: [{ id: 'l1', title: 'A' }] }]
      })
    );

    const [row] = await db.select().from(schema.collection_articles);
    expect(row).toMatchObject({
      author: 'user-1',
      last_modified_by: 'user-1',
      featured: false,
      readingTime: null,
      section: 't1',
      sort: 0
    });
    const edges = await db
      .select()
      .from(schema.junction_articles_categories)
      .orderBy(asc(schema.junction_articles_categories.sort));
    expect(edges.map((e) => e.target_id)).toEqual(['t2', 't1']);
    expect(await db.select().from(schema.collection_articles_og_image)).toMatchObject([
      { parent_id: 'a1', file_id: 'og' }
    ]);
    expect(await db.select().from(schema.collection_articles_gallery)).toHaveLength(2);
    expect(await db.select().from(schema.collection_articles_link_groups_links)).toMatchObject([
      { id: 'l1', parent_id: 'lg1' }
    ]);
    expect(await db.select().from(schema.collection_articles_link_groups_icon)).toMatchObject([
      { parent_id: 'lg1', file_id: 'i1' }
    ]);
    expect(await db.select().from(schema.taggables)).toMatchObject([
      { taggable_type: 'collection_articles', taggable_id: 'a1' }
    ]);
  });

  it("keeps a use's crop and alt text across saves that send plain ids", async () => {
    const crop = { x: 0.1, y: 0, width: 0.5, height: 0.5 };
    const uses = () =>
      db
        .select()
        .from(schema.collection_articles_gallery)
        .orderBy(asc(schema.collection_articles_gallery.sort));

    await ok(article({ gallery: ['g1', { id: 'g2', crop, alt_override: 'Here' }] }));
    expect(await uses()).toMatchObject([
      { file_id: 'g1', crop: null, alt_override: null },
      { file_id: 'g2', crop: JSON.stringify(crop), alt_override: 'Here' }
    ]);

    await ok(article({ gallery: ['g2', 'g1'] }));
    expect(await uses()).toMatchObject([
      { file_id: 'g2', crop: JSON.stringify(crop), alt_override: 'Here' },
      { file_id: 'g1' }
    ]);

    await ok(article({ gallery: [{ id: 'g2', crop: null, alt_override: null }] }));
    expect(await uses()).toMatchObject([{ file_id: 'g2', crop: null, alt_override: null }]);
  });

  it('keeps a given author and leaves it when the form sends none', async () => {
    await ok(article({ author: [{ id: 'someone' }] }));
    await ok(article({ author: '' }));
    const [row] = await db.select().from(schema.collection_articles);
    expect(row.author).toBe('someone');
  });

  it('makes an empty slug from the title, and leaves one the save does not send', async () => {
    await ok(article({ title: 'First Post', slug: '' }));
    let [row] = await db.select().from(schema.collection_articles);
    expect(row.slug).toBe('first-post');

    await ok(collection('articles', { id: 'a1', data: { title: 'Renamed' } }));
    [row] = await db.select().from(schema.collection_articles);
    expect(row.slug).toBe('first-post');

    await ok(article({ title: 'Renamed', slug: '' }));
    [row] = await db.select().from(schema.collection_articles);
    expect(row.slug).toBe('renamed');
  });

  it('makes an empty slug from the title on a translation too', async () => {
    await ok(
      collection('guides', { id: 'g1', data: { title: 'Guide', slug: '', status: 'draft' } })
    );
    const [row] = await db.select().from(schema.collection_guides_locales);
    expect(row.slug).toBe('guide');
  });
});

describe('blocks', () => {
  const blocks = () => [
    {
      id: 'b-hero',
      blockType: 'hero',
      sort: 0,
      group_id: 'g1',
      content: { title: 'Welcome', image: 'img', ctaButtons: [{ id: 'cta', text: 'Go' }] }
    },
    {
      id: 'b-cards',
      blockType: 'cards',
      sort: 1,
      content: {
        heading: 'Read',
        picks: [{ id: 'a1' }],
        cards: [
          { id: 'c1', title: 'One', image: 'c1-img', links: [{ id: 'cl1', label: 'x' }] },
          { id: 'c2', title: 'Two', links: [{ id: 'cl2', label: 'y' }] }
        ]
      }
    }
  ];

  it('writes blocks with their arrays, files and relations on the item', async () => {
    await ok(article({ blocks: blocks(), blockGroups: [{ id: 'g1', sort: 0, layout: 'wide' }] }));

    expect(await db.select().from(schema.block_hero)).toMatchObject([
      { id: 'b-hero', collection_id: 'a1', group_id: 'g1', sort: 0, title: 'Welcome' }
    ]);
    expect(await db.select().from(schema.block_hero_image)).toMatchObject([
      { parent_id: 'b-hero', parent_type: 'block', file_id: 'img' }
    ]);
    expect(await db.select().from(schema.block_hero_cta_buttons)).toMatchObject([
      { id: 'cta', block_id: 'b-hero' }
    ]);
    expect(await db.select().from(schema.block_cards_cards_links)).toHaveLength(2);
    expect(await db.select().from(schema.junction_cards_picks)).toMatchObject([
      { block_id: 'b-cards', target_id: 'a1' }
    ]);
    expect(await db.select().from(schema.blockGroups)).toMatchObject([
      { id: 'g1', collection_id: 'a1', layout: 'wide' }
    ]);
  });

  it('matches blocks by id, deleting removed ones with everything below them', async () => {
    await ok(article({ blocks: blocks(), blockGroups: [{ id: 'g1', sort: 0 }] }));
    const [cards] = blocks().slice(1);
    cards.content.cards = [cards.content.cards[1]];
    await ok(article({ blocks: [{ ...cards, sort: 0 }], blockGroups: [] }));

    for (const t of [
      schema.block_hero,
      schema.block_hero_image,
      schema.block_hero_cta_buttons,
      schema.blockGroups,
      schema.block_cards_cards_image
    ]) {
      expect(await db.select().from(t)).toEqual([]);
    }
    expect(await db.select().from(schema.block_cards)).toMatchObject([{ id: 'b-cards', sort: 0 }]);
    expect(await db.select().from(schema.block_cards_cards)).toMatchObject([{ id: 'c2' }]);
    expect(await db.select().from(schema.block_cards_cards_links)).toMatchObject([{ id: 'cl2' }]);
  });

  it('stores audiences on blocks and groups separated by spaces', async () => {
    const [hero] = blocks();
    hero.content = { ...hero.content, audiences: ['developers', 'business'] } as never;
    await ok(
      article({ blocks: [hero], blockGroups: [{ id: 'g1', sort: 0, audiences: ['business'] }] })
    );
    expect(await db.select().from(schema.block_hero)).toMatchObject([
      { audiences: 'developers business' }
    ]);
    expect(await db.select().from(schema.blockGroups)).toMatchObject([{ audiences: 'business' }]);

    hero.content = { ...hero.content, audiences: [] } as never;
    await ok(article({ blocks: [hero], blockGroups: [{ id: 'g1', sort: 0, audiences: '' }] }));
    expect(await db.select().from(schema.block_hero)).toMatchObject([{ audiences: null }]);
    expect(await db.select().from(schema.blockGroups)).toMatchObject([{ audiences: null }]);
  });

  it('leaves blocks alone when the save sends none', async () => {
    await ok(article({ blocks: blocks() }));
    await ok(article({ title: 'Renamed' }));
    expect(await db.select().from(schema.block_cards)).toHaveLength(1);
  });

  it("gives a copied item's blocks fresh ids", async () => {
    await ok(article({ blocks: blocks() }));
    await ok(
      collection('articles', {
        id: 'a2',
        data: { title: 'Copy', slug: 'copy', status: 'draft', blocks: blocks() }
      })
    );
    const heroes = await db.select().from(schema.block_hero);
    expect(heroes).toHaveLength(2);
    expect(heroes.find((h) => h.collection_id === 'a1')?.id).toBe('b-hero');
    expect(heroes.find((h) => h.collection_id === 'a2')?.id).not.toBe('b-hero');
  });

  it('saves a block on its own, keeping its place', async () => {
    await ok(article({ blocks: blocks() }));
    await ok({ kind: 'block', slug: 'hero', id: 'b-hero', data: { title: 'Hi', sort: 9 }, user });
    expect(await db.select().from(schema.block_hero)).toMatchObject([
      { title: 'Hi', sort: 0, collection_id: 'a1' }
    ]);
    expect(
      await save.saveEntity({ kind: 'block', slug: 'hero', id: 'nope', data: {}, user })
    ).toMatchObject({ success: false });
  });
});

describe('localized collections', () => {
  it('keeps author on the main row and content, children and blocks on the translation', async () => {
    const en = await ok(
      collection('guides', {
        id: 'g1',
        data: {
          title: 'Guide',
          status: 'draft',
          body: '<p>Hi</p>',
          steps: [{ id: 's1', title: 'One' }],
          blocks: [{ id: 'b1', blockType: 'hero', sort: 0, content: { title: 'Hero' } }]
        }
      })
    );
    const nb = await ok(
      collection('guides', {
        id: 'g1',
        locale: 'nb',
        data: { title: 'Veiledning', status: 'draft' }
      })
    );

    expect(await db.select().from(schema.collection_guides)).toMatchObject([
      { id: 'g1', author: 'user-1' }
    ]);
    const rows = await db
      .select()
      .from(schema.collection_guides_locales)
      .orderBy(asc(schema.collection_guides_locales.locale));
    expect(rows.map((r) => [r.locale, r.title, r.slug, r.body])).toEqual([
      ['en', 'Guide', 'guide', '<p>Hi</p>'],
      ['nb', 'Veiledning', 'veiledning', null]
    ]);
    expect(await db.select().from(schema.collection_guides_steps)).toMatchObject([
      { collection_id: en.entityId }
    ]);
    expect(
      await db
        .select()
        .from(schema.block_hero)
        .where(eq(schema.block_hero.collection_id, nb.entityId))
    ).toEqual([]);
    expect(await db.select().from(schema.block_hero)).toMatchObject([
      { id: 'b1', collection_id: en.entityId }
    ]);
  });
});

describe('reverse fields with a localized owner', () => {
  it("writes edges on the owner's translation in the saving locale", async () => {
    for (const [id, locale] of [
      ['g1', 'en'],
      ['g1', 'nb'],
      ['g2', 'en']
    ] as const) {
      await ok(
        collection('guides', {
          id,
          locale,
          data: {
            title: `${id} ${locale}`,
            status: 'published',
            related: id === 'g1' ? ['a1'] : []
          }
        })
      );
    }
    await ok(article({ guides: ['g2', 'g1'] }));

    const edges = await db
      .select({
        locale: schema.collection_guides_locales.locale,
        guide: schema.collection_guides_locales.guides_id,
        inverse: schema.junction_guides_related.inverse_sort
      })
      .from(schema.junction_guides_related)
      .innerJoin(
        schema.collection_guides_locales,
        eq(schema.collection_guides_locales.id, schema.junction_guides_related.collection_id)
      )
      .orderBy(
        asc(schema.collection_guides_locales.locale),
        asc(schema.junction_guides_related.inverse_sort)
      );
    expect(edges).toEqual([
      { locale: 'en', guide: 'g2', inverse: 0 },
      { locale: 'en', guide: 'g1', inverse: 1 },
      { locale: 'nb', guide: 'g1', inverse: 0 }
    ]);

    await ok(article({ guides: ['g2'] }));
    const left = await db.select().from(schema.junction_guides_related);
    expect(left).toHaveLength(2);
  });
});

describe('stale saves', () => {
  const at = (s: number) => new Date(s * 1000);
  const kari = { id: 'kari' };

  beforeEach(async () => {
    await db.insert(schema.users).values({ id: 'kari', email: 'kari@example.com', name: 'Kari' });
    await ok({ ...article(), dates: { updated: at(1000) } });
  });

  it('refuses a save started from an older copy, naming who saved', async () => {
    await ok({ ...article({ title: 'Kari' }), user: kari, dates: { updated: at(2000) } });
    const result = await save.saveEntity({ ...article({ title: 'Mine' }), expected: at(1000) });
    expect(result).toMatchObject({
      success: false,
      conflict: { at: at(2000), by: 'kari', byName: 'Kari' }
    });
    expect(await db.select().from(schema.collection_articles)).toMatchObject([{ title: 'Kari' }]);
  });

  it('saves from the current copy, and from the version its own save returned', async () => {
    const first = await ok({ ...article({ title: 'One' }), expected: at(1000) });
    await ok({ ...article({ title: 'Two' }), expected: first.updatedAt });
    expect(await db.select().from(schema.collection_articles)).toMatchObject([{ title: 'Two' }]);
  });

  it('overwrites when no version is given', async () => {
    await ok({ ...article({ title: 'Kari' }), user: kari, dates: { updated: at(2000) } });
    await ok(article({ title: 'Mine' }));
    expect(await db.select().from(schema.collection_articles)).toMatchObject([{ title: 'Mine' }]);
  });

  it('checks the translation being saved, not the other locales', async () => {
    const guide = (locale: string, title: string) =>
      collection('guides', { id: 'g1', locale, data: { title, status: 'draft' } });
    await ok({ ...guide('en', 'Guide'), dates: { updated: at(1000) } });
    await ok({ ...guide('nb', 'Veiledning'), user: kari, dates: { updated: at(2000) } });
    await ok({ ...guide('en', 'Guide 2'), expected: at(1000) });
    const result = await save.saveEntity({ ...guide('nb', 'Mine'), expected: at(1000) });
    expect(result).toMatchObject({ success: false, conflict: { by: 'kari' } });
  });
});
