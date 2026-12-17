import { beforeEach, describe, expect, it } from 'vitest';
import { clearStaleCrops, findStaleCrops } from '../cli/tools/file-crops.js';
import { createFixtureDb, schema, type FixtureDb } from './helpers/fixture';

let db: FixtureDb;

beforeEach(async () => {
  db = await createFixtureDb();
});

const area = { x: 0, y: 0, width: 0.5, height: 0.5 };

// The fixture's articles gallery, with its crop locked to 16:9
const templates = {
  collections: {
    articles: {
      fields: {
        gallery: { type: 'file', items: { multiple: true, crop: { aspectRatio: 16 / 9 } } }
      }
    }
  }
};

describe('stale crops', () => {
  it('finds crops made for another ratio and clears them', async () => {
    await db.insert(schema.collection_articles_gallery).values([
      {
        id: 'fits',
        parent_id: 'a1',
        parent_type: 'collection',
        file_id: 'f1',
        sort: 0,
        crop: JSON.stringify({ ...area, ratio: 16 / 9 })
      },
      {
        id: 'old',
        parent_id: 'a1',
        parent_type: 'collection',
        file_id: 'f2',
        sort: 1,
        crop: JSON.stringify({ ...area, ratio: 4 / 3 })
      },
      {
        id: 'free',
        parent_id: 'a1',
        parent_type: 'collection',
        file_id: 'f3',
        sort: 2,
        crop: JSON.stringify(area)
      },
      { id: 'none', parent_id: 'a1', parent_type: 'collection', file_id: 'f4', sort: 3 }
    ]);

    const found = await findStaleCrops(db, templates);
    expect(found).toMatchObject([
      {
        kind: 'collection',
        slug: 'articles',
        path: 'gallery',
        ratio: '16:9',
        count: 2,
        ids: ['old', 'free']
      }
    ]);

    await clearStaleCrops(db, found);
    const rows = await db.select().from(schema.collection_articles_gallery);
    expect(Object.fromEntries(rows.map((r) => [r.id, r.crop !== null]))).toEqual({
      fits: true,
      old: false,
      free: false,
      none: false
    });
    expect(await findStaleCrops(db, templates)).toEqual([]);
  });

  it('leaves fields without a locked ratio alone', async () => {
    await db.insert(schema.collection_articles_gallery).values({
      id: 'any',
      parent_id: 'a1',
      parent_type: 'collection',
      file_id: 'f1',
      sort: 0,
      crop: JSON.stringify({ ...area, ratio: 4 / 3 })
    });
    const free = {
      collections: { articles: { fields: { gallery: { type: 'file', items: { crop: true } } } } }
    };
    expect(await findStaleCrops(db, free)).toEqual([]);
  });
});
