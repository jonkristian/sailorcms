import { beforeEach, describe, expect, it } from 'vitest';
import { and, asc } from 'drizzle-orm';
import { createRowResolver } from '../src/lib/sailor/core/content/rows';
import { createSaveModule } from '../src/lib/sailor/core/content/save';
import {
  createFixtureDb,
  fieldConfigurations,
  forwardRelations,
  schema,
  type FixtureDb
} from './helpers/fixture';

let db: FixtureDb;
let rows: ReturnType<typeof createRowResolver>;
let fallback: 'default' | 'strict';

const user = { id: 'u' };

beforeEach(async () => {
  db = await createFixtureDb();
  fallback = 'default';
  rows = createRowResolver({
    db,
    schema: schema as never,
    definitions: fieldConfigurations as never,
    settings: () => ({ defaultLocale: 'en', fallback })
  });
  const save = createSaveModule({
    db,
    schema: schema as never,
    definitions: fieldConfigurations as never,
    relations: forwardRelations as never,
    defaultLocale: () => 'en'
  });
  const saved = await save.saveMany([
    {
      kind: 'collection',
      slug: 'guides',
      id: 'g1',
      user,
      data: { title: 'Guide', slug: 'guide', status: 'published' }
    },
    {
      kind: 'collection',
      slug: 'guides',
      id: 'g1',
      locale: 'nb',
      user,
      data: { title: 'Veiledning', slug: 'veiledning', status: 'draft' }
    },
    {
      kind: 'collection',
      slug: 'guides',
      id: 'g2',
      user,
      data: { title: 'Other', slug: 'other', status: 'published' }
    },
    {
      kind: 'collection',
      slug: 'articles',
      id: 'a1',
      user,
      data: { title: 'Plain', slug: 'plain', status: 'published' }
    },
    { kind: 'global', slug: 'site', user, data: { email: 'hi@example.com' } }
  ]);
  if (!saved.success) throw new Error(saved.error);
});

describe('resolveItem', () => {
  it('merges the main row with the requested translation', async () => {
    const item = await rows.resolveItem('collection', 'guides', { id: 'g1' }, { locale: 'nb' });
    expect(item).toMatchObject({ itemId: 'g1', locale: 'nb' });
    expect(item!.ownerId).toBe(item!.localeId);
    expect(item!.row).toMatchObject({ id: 'g1', title: 'Veiledning', author: 'u', locale: 'nb' });
    expect(item!.row._localeId).toBe(item!.localeId);
    expect(item!.row).not.toHaveProperty('guides_id');
  });

  it('finds an item by slug in the requested locale, then the default', async () => {
    const nb = await rows.resolveItem(
      'collection',
      'guides',
      { slug: 'veiledning' },
      { locale: 'nb' }
    );
    expect(nb?.itemId).toBe('g1');
    const viaDefault = await rows.resolveItem(
      'collection',
      'guides',
      { slug: 'guide' },
      { locale: 'nb' }
    );
    expect(viaDefault?.row.title).toBe('Veiledning');
  });

  it('falls back to the default locale, marking it', async () => {
    const item = await rows.resolveItem('collection', 'guides', { id: 'g2' }, { locale: 'nb' });
    expect(item).toMatchObject({ locale: 'en' });
    expect(item!.row).toMatchObject({ title: 'Other', isFallback: true, requestedLocale: 'nb' });
  });

  it('applies the status to the translation, including the fallback', async () => {
    expect(
      await rows.resolveItem(
        'collection',
        'guides',
        { id: 'g1' },
        { locale: 'nb', status: 'published' }
      )
    ).toMatchObject({ locale: 'en', row: { title: 'Guide', isFallback: true } });
    fallback = 'strict';
    expect(
      await rows.resolveItem('collection', 'guides', { id: 'g2' }, { locale: 'nb' })
    ).toBeNull();
  });

  it('prefills a missing translation from the default locale for the editor', async () => {
    const item = await rows.resolveItem(
      'collection',
      'guides',
      { id: 'g2' },
      { locale: 'nb', missing: 'prefill' }
    );
    expect(item).toMatchObject({ locale: 'nb', localeId: null });
    expect(item!.ownerId).not.toBeNull();
    expect(item!.row).toMatchObject({
      title: 'Other',
      _localeId: null,
      _localePrefilledFrom: 'en',
      locale: 'nb'
    });
  });

  it('throws when a write needs a translation that is missing', async () => {
    await expect(
      rows.resolveItem('collection', 'guides', { id: 'g2' }, { locale: 'nb', missing: 'require' })
    ).rejects.toThrow(/no 'nb' translation/);
  });

  it('leaves soft-deleted items out unless asked', async () => {
    const { collection_guides: main } = schema;
    await db.update(main).set({ deleted_at: new Date() });
    expect(await rows.resolveItem('collection', 'guides', { id: 'g1' })).toBeNull();
    expect(
      await rows.resolveItem('collection', 'guides', { id: 'g1' }, { deleted: 'only' })
    ).not.toBeNull();
  });

  it('reads plain items and flat globals from the main row', async () => {
    const plain = await rows.resolveItem('collection', 'articles', { slug: 'plain' });
    expect(plain).toMatchObject({ itemId: 'a1', ownerId: 'a1', localeId: null, locale: null });
    const site = await rows.resolveItem('global', 'site');
    expect(site?.row).toMatchObject({ id: 'site', email: 'hi@example.com' });
  });
});

describe('labels and translations', () => {
  it('labels items from their translation, falling back to nothing', async () => {
    const labels = await rows.labelsOf('collection', 'guides', ['g1', 'g2'], 'nb');
    expect(labels.get('g1')).toEqual({ title: 'Veiledning', slug: 'veiledning' });
    expect(labels.get('g2')).toEqual({ title: null, slug: null });
    expect((await rows.labelsOf('collection', 'guides', ['g2'])).get('g2')?.title).toBe('Other');
  });

  it('lists every translation of an item', async () => {
    const translations = await rows.translationsOf('collection', 'guides', ['g1', 'g2']);
    expect(translations.get('g1')?.map((t) => [t.locale, t.slug])).toEqual([
      ['en', 'guide'],
      ['nb', 'veiledning']
    ]);
    expect(translations.get('g2')).toHaveLength(1);
  });
});

describe('lists', () => {
  async function list(opts: Parameters<typeof rows.listSource>[2]) {
    const source = rows.listSource('collection', 'guides', opts)!;
    const listed = await source
      .from({
        id: source.main.id,
        ownerId: source.ownerId,
        isFallback: source.isFallback,
        title: source.column('title')
      })
      .where(and(...source.where))
      .orderBy(asc(source.main.id));
    return { listed, items: await rows.hydrate('collection', 'guides', listed, opts?.locale) };
  }

  it('lists the requested translation, falling back per item', async () => {
    const { listed, items } = await list({ locale: 'nb' });
    expect(listed.map((row: any) => [row.id, row.title, Number(row.isFallback)])).toEqual([
      ['g1', 'Veiledning', 0],
      ['g2', 'Other', 1]
    ]);
    expect(items[1]).toMatchObject({
      id: 'g2',
      title: 'Other',
      isFallback: true,
      requestedLocale: 'nb'
    });
    expect(items[0]).not.toHaveProperty('isFallback');
  });

  it('leaves untranslated items out when strict', async () => {
    const { items } = await list({ locale: 'nb', missing: 'strict' });
    expect(items.map((item) => item.id)).toEqual(['g1']);
  });

  it('falls back past a translation in another status, like single items', async () => {
    const { items } = await list({ locale: 'nb', status: 'published' });
    expect(items.map((item) => [item.id, item.title])).toEqual([
      ['g1', 'Guide'],
      ['g2', 'Other']
    ]);
  });

  it('lists plain entities from the main row', async () => {
    const source = rows.listSource('collection', 'articles')!;
    const listed = await source
      .from({ id: source.main.id, ownerId: source.ownerId, isFallback: source.isFallback })
      .where(and(...source.where));
    expect(await rows.hydrate('collection', 'articles', listed)).toMatchObject([
      { id: 'a1', title: 'Plain' }
    ]);
  });
});

describe('lists with any translation', () => {
  it('shows an item only translated into another language', async () => {
    const save = createSaveModule({
      db,
      schema: schema as never,
      definitions: fieldConfigurations as never,
      relations: forwardRelations as never,
      defaultLocale: () => 'en'
    });
    await save.saveEntity({
      kind: 'collection',
      slug: 'guides',
      id: 'g3',
      locale: 'nb',
      user,
      data: { title: 'Bare norsk', status: 'published' }
    });
    const source = rows.listSource('collection', 'guides', { missing: 'any' })!;
    const listed = await source
      .from({ id: source.main.id, ownerId: source.ownerId, isFallback: source.isFallback })
      .where(and(...source.where))
      .orderBy(asc(source.main.id));
    const items = await rows.hydrate('collection', 'guides', listed);
    expect(items.map((item) => [item.id, item.title])).toEqual([
      ['g1', 'Guide'],
      ['g2', 'Other'],
      ['g3', 'Bare norsk']
    ]);
  });
});
