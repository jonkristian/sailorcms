import { beforeEach, describe, expect, it } from 'vitest';
import { and, asc, eq } from 'drizzle-orm';
import {
  createSaveModule,
  type SaveInput,
  type SavedEntity
} from '../src/lib/sailor/core/content/save';
import {
  createFixtureDb,
  fieldConfigurations,
  forwardRelations,
  schema,
  type FixtureDb
} from './helpers/fixture';

const user = { id: 'user-1' };

let db: FixtureDb;
let saved: SavedEntity[];
let save: ReturnType<typeof createSaveModule>;

beforeEach(async () => {
  db = await createFixtureDb();
  saved = [];
  save = createSaveModule({
    db,
    schema: schema as never,
    definitions: fieldConfigurations as never,
    relations: forwardRelations as never,
    defaultLocale: () => 'en',
    afterSave: async (entity) => {
      saved.push(entity);
    }
  });
});

const global = (slug: string, rest: Partial<SaveInput>): SaveInput => ({
  kind: 'global',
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

describe('flat globals', () => {
  it('saves columns, files and arrays on the singleton row', async () => {
    const result = await ok(
      global('site', {
        data: {
          email: 'hi@example.com',
          maintenance: 'true',
          logo: [{ id: 'file-1' }],
          socialLinks: [
            { id: 's1', title: 'Mastodon', url: 'https://m' },
            { id: 's2', title: 'GitHub', url: 'https://g' }
          ]
        }
      })
    );
    expect(result).toEqual({
      success: true,
      itemId: 'site',
      entityId: 'site',
      updatedAt: expect.any(Date)
    });

    const [row] = await db.select().from(schema.global_site);
    expect(row).toMatchObject({ id: 'site', email: 'hi@example.com', maintenance: true });
    expect(row.last_modified_by).toBe('user-1');

    const logo = await db.select().from(schema.global_site_logo);
    expect(logo).toMatchObject([{ parent_id: 'site', parent_type: 'global', file_id: 'file-1' }]);

    const links = await db
      .select()
      .from(schema.global_site_social_links)
      .orderBy(asc(schema.global_site_social_links.sort));
    expect(links.map((l) => [l.id, l.sort, l.global_id])).toEqual([
      ['s1', 0, 'site'],
      ['s2', 1, 'site']
    ]);
  });

  it('leaves fields missing from the submission untouched', async () => {
    await ok(
      global('site', {
        data: { email: 'a@example.com', maintenance: true, socialLinks: [{ id: 's1', title: 'A' }] }
      })
    );
    await ok(global('site', { data: { email: 'b@example.com' } }));

    const [row] = await db.select().from(schema.global_site);
    expect(row).toMatchObject({ email: 'b@example.com', maintenance: true });
    expect(await db.select().from(schema.global_site_social_links)).toHaveLength(1);
  });

  it('keeps false and 0 rather than treating them as empty', async () => {
    await ok(global('site', { data: { maintenance: true } }));
    await ok(global('site', { data: { maintenance: false } }));
    const [row] = await db.select().from(schema.global_site);
    expect(row.maintenance).toBe(false);
  });
});

describe('array rows', () => {
  const columns = (links: { label: string }[]) => [
    { id: 'c1', heading: 'One', icon: 'icon-1', links: [{ id: 'l1', label: 'a' }, ...links] },
    { id: 'c2', heading: 'Two', links: [{ id: 'l3', label: 'c' }] }
  ];

  it('writes nested arrays and their files under each row', async () => {
    await ok(
      global('site', { data: { footerColumns: columns([{ id: 'l2', label: 'b' } as never]) } })
    );

    const nested = await db
      .select()
      .from(schema.global_site_footer_columns_links)
      .orderBy(asc(schema.global_site_footer_columns_links.label));
    expect(nested.map((l) => [l.id, l.parent_id, l.sort])).toEqual([
      ['l1', 'c1', 0],
      ['l2', 'c1', 1],
      ['l3', 'c2', 0]
    ]);
    expect(await db.select().from(schema.global_site_footer_columns_icon)).toMatchObject([
      { parent_id: 'c1', file_id: 'icon-1' }
    ]);
  });

  it('matches rows by id, deleting removed rows with everything below them', async () => {
    await ok(
      global('site', { data: { footerColumns: columns([{ id: 'l2', label: 'b' } as never]) } })
    );
    const [before] = await db
      .select()
      .from(schema.global_site_footer_columns)
      .where(eq(schema.global_site_footer_columns.id, 'c2'));

    await ok(
      global('site', {
        data: {
          footerColumns: [{ id: 'c2', heading: 'Two, first', links: [{ id: 'l3', label: 'c' }] }]
        }
      })
    );

    const rows = await db.select().from(schema.global_site_footer_columns);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: 'c2', heading: 'Two, first', sort: 0 });
    expect(rows[0].created_at).toEqual(before.created_at);
    expect(await db.select().from(schema.global_site_footer_columns_links)).toMatchObject([
      { id: 'l3' }
    ]);
    expect(await db.select().from(schema.global_site_footer_columns_icon)).toEqual([]);
  });

  it('keeps file links still picked, with their alt text, and reorders them', async () => {
    await ok(
      global('faq', { id: 'q1', data: { title: 'Q', status: 'draft', attachments: ['f1', 'f2'] } })
    );
    const table = schema.global_faq_attachments;
    await db.update(table).set({ alt_override: 'kept' }).where(eq(table.file_id, 'f2'));

    await ok(global('faq', { id: 'q1', data: { attachments: [{ id: 'f2' }, { id: 'f3' }] } }));

    const links = await db.select().from(table).orderBy(asc(table.sort));
    expect(links.map((l) => [l.file_id, l.sort, l.alt_override])).toEqual([
      ['f2', 0, 'kept'],
      ['f3', 1, null]
    ]);
  });

  it('keeps a nestable array tree, dropping self and dangling parents', async () => {
    await ok(
      global('nav', {
        id: 'main',
        data: {
          title: 'Main',
          status: 'published',
          items: [
            { id: 'a', label: 'A' },
            { id: 'b', label: 'B', parent_id: 'a' },
            { id: 'c', label: 'C', parent_id: 'c' },
            { id: 'd', label: 'D', parent_id: 'gone' }
          ]
        }
      })
    );
    const items = await db
      .select()
      .from(schema.global_nav_items)
      .orderBy(asc(schema.global_nav_items.sort));
    expect(items.map((i) => [i.id, i.parent_id])).toEqual([
      ['a', null],
      ['b', 'a'],
      ['c', null],
      ['d', null]
    ]);
  });

  it("gives a row another owner's id a fresh one, and follows it in the tree", async () => {
    await ok(
      global('nav', {
        id: 'one',
        data: { title: 'One', status: 'published', items: [{ id: 'a', label: 'A' }] }
      })
    );
    await ok(
      global('nav', {
        id: 'two',
        data: {
          title: 'Two',
          status: 'published',
          items: [
            { id: 'a', label: 'A copy' },
            { id: 'b', label: 'B', parent_id: 'a' }
          ]
        }
      })
    );
    const two = await db
      .select()
      .from(schema.global_nav_items)
      .where(eq(schema.global_nav_items.global_id, 'two'))
      .orderBy(asc(schema.global_nav_items.sort));
    expect(two[0].id).not.toBe('a');
    expect(two[1].parent_id).toBe(two[0].id);
    const one = await db
      .select()
      .from(schema.global_nav_items)
      .where(eq(schema.global_nav_items.global_id, 'one'));
    expect(one).toMatchObject([{ id: 'a', label: 'A' }]);
  });
});

describe('repeatable globals', () => {
  it('creates with defaults and the author, then updates', async () => {
    const created = await ok(
      global('topics', { id: 't1', data: { title: 'News', slug: 'News!', status: 'published' } })
    );
    expect(created.itemId).toBe('t1');

    const [row] = await db.select().from(schema.global_topics);
    expect(row).toMatchObject({ slug: 'news', sort: 0, author: 'user-1', parent_id: null });

    await ok(global('topics', { id: 't1', data: { sort: '3', parent_id: [{ id: 't1' }] } }));
    const [after] = await db.select().from(schema.global_topics);
    expect(after).toMatchObject({ title: 'News', sort: 3, parent_id: null });
    expect(saved.map((s) => s.created)).toEqual([true, false]);
  });

  it('saves the SEO fields of a global with options.seo, the image included', async () => {
    await ok(
      global('topics', {
        id: 't1',
        data: {
          title: 'News',
          status: 'published',
          meta_title: 'All the news',
          noindex: 'true',
          og_image: [{ id: 'file-1' }]
        }
      })
    );
    const [row] = await db.select().from(schema.global_topics);
    expect(row).toMatchObject({ meta_title: 'All the news', noindex: true });
    const image = await db.select().from(schema.global_topics_og_image);
    expect(image).toMatchObject([{ parent_id: 't1', file_id: 'file-1' }]);
  });

  it('gives a taken slug a suffix', async () => {
    await ok(
      global('topics', { id: 't1', data: { title: 'A', slug: 'same', status: 'published' } })
    );
    await ok(
      global('topics', { id: 't2', data: { title: 'B', slug: 'same', status: 'published' } })
    );
    const rows = await db.select().from(schema.global_topics).orderBy(asc(schema.global_topics.id));
    expect(rows.map((r) => r.slug)).toEqual(['same', 'same-2']);
  });

  it('writes a reverse field to the forward junction, keeping other targets', async () => {
    const articles = schema.collection_articles;
    for (const id of ['a1', 'a2']) {
      await db.insert(articles).values({ id, title: id, slug: id, status: 'published' });
    }
    await ok(global('topics', { id: 't1', data: { title: 'T1', status: 'published' } }));
    await ok(global('topics', { id: 't2', data: { title: 'T2', status: 'published' } }));
    const junction = schema.junction_articles_categories;
    await db.insert(junction).values({ id: 'e1', collection_id: 'a1', target_id: 't2', sort: 0 });

    await ok(global('topics', { id: 't1', data: { articles: [{ id: 'a2' }, { id: 'a1' }] } }));

    const edges = await db
      .select()
      .from(junction)
      .orderBy(asc(junction.target_id), asc(junction.inverse_sort));
    expect(edges.map((e) => [e.collection_id, e.target_id, e.sort, e.inverse_sort])).toEqual([
      ['a2', 't1', 0, 0],
      ['a1', 't1', 1, 1],
      ['a1', 't2', 0, 0]
    ]);

    await ok(global('topics', { id: 't1', data: { articles: [] } }));
    expect(await db.select().from(junction)).toMatchObject([{ id: 'e1' }]);
  });
});

describe('localized globals', () => {
  it('writes each translation on its own row, with children on the translation', async () => {
    await db.insert(schema.global_topics).values({ id: 'topic', title: 'T', status: 'published' });
    const en = await ok(
      global('faq', {
        id: 'q1',
        data: {
          title: 'Question',
          status: 'published',
          featured: true,
          tags: ['Help', { name: 'Billing' }],
          relatedTopics: [{ id: 'topic' }]
        }
      })
    );
    const nb = await ok(
      global('faq', {
        id: 'q1',
        locale: 'nb',
        data: { title: 'Spørsmål', status: 'draft', tags: ['Hjelp'] }
      })
    );

    expect(en.itemId).toBe('q1');
    expect(en.entityId).not.toBe(nb.entityId);
    expect(await db.select().from(schema.global_faq)).toHaveLength(1);

    const rows = await db
      .select()
      .from(schema.global_faq_locales)
      .orderBy(asc(schema.global_faq_locales.locale));
    expect(rows.map((r) => [r.locale, r.title, r.slug, r.featured])).toEqual([
      ['en', 'Question', 'question', true],
      ['nb', 'Spørsmål', 'sporsmal', false]
    ]);

    expect(await db.select().from(schema.junction_faq_related_topics)).toMatchObject([
      { global_id: en.entityId, target_id: 'topic' }
    ]);

    const tagged = await db
      .select({ id: schema.taggables.taggable_id, name: schema.tags.name })
      .from(schema.taggables)
      .innerJoin(schema.tags, eq(schema.tags.id, schema.taggables.tag_id))
      .where(eq(schema.taggables.taggable_type, 'global_faq'))
      .orderBy(asc(schema.tags.name));
    expect(tagged).toEqual([
      { id: en.entityId, name: 'Billing' },
      { id: en.entityId, name: 'Help' },
      { id: nb.entityId, name: 'Hjelp' }
    ]);
    expect(saved.map((s) => [s.locale, s.created])).toEqual([
      ['en', true],
      ['nb', true]
    ]);
  });

  it('updates the existing translation in place', async () => {
    const first = await ok(global('faq', { id: 'q1', data: { title: 'Q', status: 'draft' } }));
    const second = await ok(global('faq', { id: 'q1', data: { status: 'published' } }));
    expect(second.entityId).toBe(first.entityId);
    const rows = await db
      .select()
      .from(schema.global_faq_locales)
      .where(
        and(eq(schema.global_faq_locales.faq_id, 'q1'), eq(schema.global_faq_locales.locale, 'en'))
      );
    expect(rows).toMatchObject([{ title: 'Q', status: 'published' }]);
  });
});

describe('failures', () => {
  it('saves many all-or-nothing', async () => {
    const result = await save.saveMany([
      global('topics', { id: 't1', data: { title: 'Fine', status: 'published' } }),
      global('topics', { id: 't2', data: { status: 'published' } })
    ]);
    expect(result).toEqual({
      success: false,
      error: 'Required field missing: title.',
      field: 'title'
    });
    expect(await db.select().from(schema.global_topics)).toEqual([]);
    expect(saved).toEqual([]);
  });

  it('refuses a create or update the user may not do', async () => {
    const denied = await save.saveEntity(
      global('topics', {
        id: 't1',
        data: { title: 'T', status: 'published' },
        allow: { create: false, update: true }
      })
    );
    expect(denied).toMatchObject({ success: false, error: expect.stringMatching(/create/) });

    await ok(global('topics', { id: 't1', data: { title: 'T', status: 'published' } }));
    const locked = await save.saveEntity(
      global('topics', { id: 't1', data: { title: 'U' }, allow: { create: true, update: false } })
    );
    expect(locked).toMatchObject({ success: false, error: expect.stringMatching(/update/) });
  });

  it('saves anonymously, leaving author and last_modified_by empty', async () => {
    const result = await save.saveEntity(
      global('topics', { id: 't1', user: null, data: { title: 'Form', status: 'published' } })
    );
    expect(result.success).toBe(true);
    const [row] = await db.select().from(schema.global_topics);
    expect(row).toMatchObject({ author: null, last_modified_by: null });
  });

  it('records given dates and can skip hooks, for imports', async () => {
    const created = new Date('2014-10-07T13:08:47Z');
    const updated = new Date('2015-01-02T03:04:05Z');
    await ok(
      global('topics', {
        id: 't1',
        data: { title: 'Old', status: 'published' },
        dates: { created, updated },
        hooks: false
      })
    );
    const [row] = await db.select().from(schema.global_topics);
    expect([row.created_at, row.updated_at]).toEqual([created, updated]);
    expect(saved.map((s) => s.hooks)).toEqual([false]);
  });

  it('names an unknown global', async () => {
    expect(await save.saveEntity(global('nope', {}))).toMatchObject({
      success: false,
      error: "Unknown global 'nope'"
    });
  });
});
