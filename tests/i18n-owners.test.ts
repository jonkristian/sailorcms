import { describe, expect, it } from 'vitest';
import { asc, eq } from 'drizzle-orm';
import { createSaveModule } from '../src/lib/sailor/core/content/save';
// @ts-expect-error plain JS CLI module
import {
  countOnMain,
  deleteOrphanedChildren,
  deleteOwned,
  findOrphanedChildren,
  moveToMain,
  moveToTranslation
} from '../cli/tools/i18n-owners.js';
import { createFixtureDb, fieldConfigurations, forwardRelations, schema } from './helpers/fixture';

const guides = fieldConfigurations.collections.guides;

describe('moving localized content onto its translation', () => {
  it('moves rows left on the main row, dropping ones the translation replaced', async () => {
    const db = await createFixtureDb();
    await db.insert(schema.collection_guides).values({ id: 'g1' });
    await db.insert(schema.collection_guides_locales).values([
      { id: 'g1-en', guides_id: 'g1', locale: 'en', title: 'G', slug: 'g', status: 'draft' },
      { id: 'g1-nb', guides_id: 'g1', locale: 'nb', title: 'G', slug: 'g', status: 'draft' }
    ]);
    // Left on the main row by an earlier flip
    await db.insert(schema.collection_guides_steps).values({ id: 's1', collection_id: 'g1' });
    await db
      .insert(schema.junction_guides_related)
      .values({ id: 'j1', collection_id: 'g1', target_id: 'a1' });
    await db.insert(schema.collection_guides_cover).values([
      { id: 'c-old', parent_id: 'g1', parent_type: 'collection', file_id: 'old' },
      { id: 'c-new', parent_id: 'g1-en', parent_type: 'collection', file_id: 'new' }
    ]);
    await db.insert(schema.tags).values({ id: 't', name: 'T', slug: 't' });
    await db.insert(schema.taggables).values([
      { id: 'tg1', tag_id: 't', taggable_type: 'collection_guides', taggable_id: 'g1' },
      { id: 'tg2', tag_id: 't', taggable_type: 'collection_other', taggable_id: 'g1' }
    ]);
    await db
      .insert(schema.revisions)
      .values({ id: 'r1', entity_type: 'collection:guides', entity_id: 'g1', data: '{}' });

    expect(await countOnMain(db, 'collection', 'guides', guides, 'en')).toEqual(
      expect.arrayContaining([
        { table: 'collection_guides_steps', count: 1 },
        { table: 'collection_guides_cover', count: 1 },
        { table: 'junction_guides_related', count: 1 },
        { table: 'taggables', count: 1 },
        { table: 'revisions', count: 1 }
      ])
    );

    await moveToTranslation(db, 'collection', 'guides', guides, 'en');

    expect(await db.select().from(schema.collection_guides_steps)).toMatchObject([
      { collection_id: 'g1-en' }
    ]);
    expect(await db.select().from(schema.junction_guides_related)).toMatchObject([
      { collection_id: 'g1-en' }
    ]);
    expect(await db.select().from(schema.collection_guides_cover)).toMatchObject([{ id: 'c-new' }]);
    const tagged = await db.select().from(schema.taggables).orderBy(asc(schema.taggables.id));
    expect(tagged.map((t) => t.taggable_id)).toEqual(['g1-en', 'g1']);
    expect(
      await db.select().from(schema.revisions).where(eq(schema.revisions.id, 'r1'))
    ).toMatchObject([{ entity_id: 'g1-en' }]);
    expect(await countOnMain(db, 'collection', 'guides', guides, 'en')).toEqual([]);
  });
});

describe('deleting what translations own', () => {
  it('removes arrays, nested rows, files, junctions, blocks, groups and tags, nothing else', async () => {
    const db = await createFixtureDb();
    const save = createSaveModule({
      db,
      schema: schema as never,
      definitions: fieldConfigurations as never,
      relations: forwardRelations as never,
      defaultLocale: () => 'en'
    });
    const guide = (locale: string, title: string) =>
      save.saveEntity({
        kind: 'collection',
        slug: 'guides',
        id: 'g1',
        locale,
        user: { id: 'u' },
        data: {
          title,
          status: 'draft',
          cover: ['f1'],
          tags: [title],
          related: ['a1'],
          steps: [{ id: `${locale}-s1`, title: 'Step' }],
          blocks: [
            {
              id: `${locale}-b1`,
              blockType: 'cards',
              sort: 0,
              group_id: `${locale}-grp`,
              content: {
                picks: ['a1'],
                cards: [{ id: `${locale}-c1`, image: 'img', links: [{ id: `${locale}-l1` }] }]
              }
            }
          ],
          blockGroups: [{ id: `${locale}-grp`, sort: 0 }]
        }
      });
    const en = await guide('en', 'Guide');
    const nb = await guide('nb', 'Veiledning');
    if (!en.success || !nb.success) throw new Error('save failed');

    await deleteOwned(
      db,
      'collection',
      'guides',
      fieldConfigurations.collections.guides,
      [nb.entityId],
      fieldConfigurations.blocks
    );

    const owners = async (table: any, column: string) =>
      (await db.select().from(table)).map((row: any) => row[column]);
    expect(await owners(schema.collection_guides_cover, 'parent_id')).toEqual([en.entityId]);
    expect(await owners(schema.collection_guides_steps, 'collection_id')).toEqual([en.entityId]);
    expect(await owners(schema.junction_guides_related, 'collection_id')).toEqual([en.entityId]);
    expect(await owners(schema.block_cards, 'collection_id')).toEqual([en.entityId]);
    expect(await owners(schema.blockGroups, 'collection_id')).toEqual([en.entityId]);
    expect(await owners(schema.block_cards_cards, 'block_id')).toEqual(['en-b1']);
    expect(await owners(schema.block_cards_cards_links, 'parent_id')).toEqual(['en-c1']);
    expect(await owners(schema.block_cards_cards_image, 'parent_id')).toEqual(['en-c1']);
    expect(await owners(schema.junction_cards_picks, 'block_id')).toEqual(['en-b1']);
    expect(await owners(schema.taggables, 'taggable_id')).toEqual([en.entityId]);
    expect(await db.select().from(schema.collection_guides_locales)).toHaveLength(2);

    await moveToMain(db, 'collection', 'guides', fieldConfigurations.collections.guides, [
      [en.entityId, 'g1']
    ]);
    expect(await owners(schema.collection_guides_steps, 'collection_id')).toEqual(['g1']);
    expect(await owners(schema.block_cards, 'collection_id')).toEqual(['g1']);
    expect(await owners(schema.taggables, 'taggable_id')).toEqual(['g1']);
  });
});

describe('orphaned child rows', () => {
  it('finds and deletes what deleted items left behind, and nothing else', async () => {
    const db = await createFixtureDb();
    const save = createSaveModule({
      db,
      schema: schema as never,
      definitions: fieldConfigurations as never,
      relations: forwardRelations as never,
      defaultLocale: () => 'en'
    });
    for (const id of ['keep', 'gone']) {
      const result = await save.saveEntity({
        kind: 'collection',
        slug: 'articles',
        id,
        user: { id: 'u' },
        data: {
          title: id,
          slug: id,
          status: 'draft',
          tags: ['T'],
          gallery: ['f1'],
          linkGroups: [{ id: `${id}-lg`, links: [{ id: `${id}-l` }] }],
          blocks: [
            { id: `${id}-b`, blockType: 'cards', sort: 0, content: { cards: [{ id: `${id}-c` }] } }
          ]
        }
      });
      if (!result.success) throw new Error(result.error);
    }
    // A purge from before cascades existed: only the row went
    await db.delete(schema.collection_articles).where(eq(schema.collection_articles.id, 'gone'));

    const templates = {
      collections: fieldConfigurations.collections,
      globals: fieldConfigurations.globals,
      blocks: fieldConfigurations.blocks
    };
    const found = await findOrphanedChildren(db, templates);
    expect(found.map((f: any) => [f.kind, f.slug, f.ids])).toEqual([
      ['collection', 'articles', ['gone']],
      ['block', 'cards', ['gone-b']]
    ]);

    await deleteOrphanedChildren(db, found, templates.blocks);
    expect(await findOrphanedChildren(db, templates)).toEqual([]);
    const ids = async (table: any) => (await db.select().from(table)).map((row: any) => row.id);
    expect(await ids(schema.collection_articles_link_groups)).toEqual(['keep-lg']);
    expect(await ids(schema.collection_articles_link_groups_links)).toEqual(['keep-l']);
    expect(await ids(schema.block_cards)).toEqual(['keep-b']);
    expect(await ids(schema.block_cards_cards)).toEqual(['keep-c']);
    expect(await db.select().from(schema.collection_articles_gallery)).toHaveLength(1);
    expect(await db.select().from(schema.taggables)).toHaveLength(1);
  });
});
