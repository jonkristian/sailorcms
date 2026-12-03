import { describe, expect, it } from 'vitest';
import { asc, eq } from 'drizzle-orm';
// @ts-expect-error plain JS CLI module
import { countOnMain, moveToTranslation } from '../cli/tools/i18n-owners.js';
import { createFixtureDb, fieldConfigurations, schema } from './helpers/fixture';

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
