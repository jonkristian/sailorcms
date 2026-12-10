import { beforeEach, describe, expect, it } from 'vitest';
import { asc } from 'drizzle-orm';
import { createSaveModule, type SaveInput } from '../src/lib/sailor/core/content/save';
import { createRowEdit } from '../src/lib/sailor/core/edit/edit-rows';
import {
  choiceInput,
  choiceOptions,
  editKey,
  parseEditKey,
  parseFieldKey,
  rowKey,
  storedChoice,
  type EditTarget
} from '../src/lib/sailor/core/edit/edit-ref';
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
let rows: ReturnType<typeof createRowEdit>;

beforeEach(async () => {
  db = await createFixtureDb();
  save = createSaveModule({
    db,
    schema: schema as never,
    definitions: fieldConfigurations as never,
    relations: forwardRelations as never,
    defaultLocale: () => 'en'
  });
  rows = createRowEdit({
    db,
    schema: schema as never,
    definitions: fieldConfigurations as never
  });
});

async function ok(input: SaveInput) {
  const result = await save.saveEntity(input);
  if (!result.success) throw new Error(result.error);
  return result;
}

/** Edit one field of one row the way the page does: by key, through `saveEntity`. */
async function editRow(key: string, field: string, value: unknown) {
  const parsed = parseFieldKey(key);
  if (!parsed) return null;
  const edit = await rows.rowEdit(parsed.target, parsed.path, field, value);
  if (!edit) return null;
  const { target } = parsed;
  await ok({
    kind: target.kind,
    slug: target.slug,
    id: target.id,
    data: edit.data,
    locale: edit.locale,
    user,
    allow: { create: false, update: true },
    revision: false
  });
  return edit;
}

describe('edit keys', () => {
  const block: EditTarget = { kind: 'block', slug: 'cards', id: 'b1', locale: null };

  it('names a row by its parent, field and id, a step per level', () => {
    const card = rowKey(editKey(block), 'cards', 'c1');
    expect(card).toBe('block:cards:b1/cards/c1');
    expect(parseFieldKey(rowKey(card, 'links', 'l1'))).toEqual({
      target: block,
      path: [
        { field: 'cards', id: 'c1' },
        { field: 'links', id: 'l1' }
      ]
    });
  });

  it('keeps the locale of a translation', () => {
    const key = rowKey('collection:guides:g1:nb', 'steps', 's1');
    expect(parseFieldKey(key)?.target).toEqual({
      kind: 'collection',
      slug: 'guides',
      id: 'g1',
      locale: 'nb'
    });
  });

  it('reads an item key with no path, and rejects broken ones', () => {
    expect(parseFieldKey('global:site:site')).toEqual({
      target: { kind: 'global', slug: 'site', id: 'site', locale: null },
      path: []
    });
    expect(parseEditKey('block:cards:b1/cards/c1')).toBeNull();
    expect(parseFieldKey('block:cards:b1/cards')).toBeNull();
    expect(parseFieldKey('block:cards:b1//c1')).toBeNull();
    expect(parseFieldKey('row:cards:b1')).toBeNull();
  });
});

describe('row edits', () => {
  const article = (data: Record<string, unknown> = {}) =>
    ok({
      kind: 'collection',
      slug: 'articles',
      id: 'a1',
      user,
      data: { title: 'Hello', slug: 'hello', status: 'draft', ...data }
    });

  const cardsBlock = {
    id: 'b-cards',
    blockType: 'cards',
    sort: 0,
    content: {
      heading: 'Read',
      cards: [
        { id: 'c1', title: 'One', image: 'c1-img', links: [{ id: 'l1', label: 'x' }] },
        { id: 'c2', title: 'Two', links: [{ id: 'l2', label: 'y' }] }
      ]
    }
  };

  it("changes one field of a block's row and leaves the rest as it was", async () => {
    await article({ blocks: [cardsBlock] });

    expect(await editRow('block:cards:b-cards/cards/c2', 'title', 'Second')).not.toBeNull();

    expect(
      await db.select().from(schema.block_cards_cards).orderBy(asc(schema.block_cards_cards.sort))
    ).toMatchObject([
      { id: 'c1', title: 'One', sort: 0 },
      { id: 'c2', title: 'Second', sort: 1 }
    ]);
    expect(await db.select().from(schema.block_cards_cards_links)).toHaveLength(2);
    expect(await db.select().from(schema.block_cards_cards_image)).toMatchObject([
      { parent_id: 'c1', file_id: 'c1-img' }
    ]);
    expect(await db.select().from(schema.block_cards)).toMatchObject([{ heading: 'Read' }]);
  });

  it('changes a nested row and an image field on a row', async () => {
    await article({ blocks: [cardsBlock] });

    await editRow('block:cards:b-cards/cards/c1/links/l1', 'label', 'Docs');
    await editRow('block:cards:b-cards/cards/c2', 'image', ['c2-img']);

    expect(await db.select().from(schema.block_cards_cards_links)).toMatchObject(
      expect.arrayContaining([
        expect.objectContaining({ id: 'l1', label: 'Docs', parent_id: 'c1' }),
        expect.objectContaining({ id: 'l2', label: 'y', parent_id: 'c2' })
      ])
    );
    expect(await db.select().from(schema.block_cards_cards_image)).toHaveLength(2);
  });

  it("changes a row of an item's own array", async () => {
    await article({
      linkGroups: [
        { id: 'lg1', label: 'Read', links: [{ id: 'k1', title: 'A' }] },
        { id: 'lg2', label: 'Watch' }
      ]
    });

    await editRow('collection:articles:a1/linkGroups/lg1/links/k1', 'title', 'Alpha');

    expect(await db.select().from(schema.collection_articles_link_groups)).toHaveLength(2);
    expect(await db.select().from(schema.collection_articles_link_groups_links)).toMatchObject([
      { id: 'k1', title: 'Alpha', parent_id: 'lg1' }
    ]);
  });

  it("keeps a nestable array's tree and saves in the row's own translation", async () => {
    await ok({
      kind: 'collection',
      slug: 'guides',
      id: 'g1',
      user,
      data: {
        title: 'Guide',
        slug: 'guide',
        status: 'published',
        steps: [{ id: 'en-1', title: 'Start' }]
      }
    });
    await ok({
      kind: 'collection',
      slug: 'guides',
      id: 'g1',
      locale: 'nb',
      user,
      data: {
        title: 'Veiledning',
        slug: 'veiledning',
        status: 'published',
        steps: [
          { id: 'nb-1', title: 'Start' },
          { id: 'nb-2', title: 'Under', parent_id: 'nb-1' }
        ]
      }
    });

    const edit = await editRow('collection:guides:g1:nb/steps/nb-2', 'title', 'Steg');

    expect(edit?.locale).toBe('nb');
    const steps = await db.select().from(schema.collection_guides_steps);
    expect(steps).toHaveLength(3);
    expect(steps).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'en-1', title: 'Start' }),
        expect.objectContaining({ id: 'nb-1', title: 'Start', parent_id: null }),
        expect.objectContaining({ id: 'nb-2', title: 'Steg', parent_id: 'nb-1' })
      ])
    );
  });

  it("refuses a row that isn't the item's, or doesn't exist", async () => {
    await article({ blocks: [cardsBlock] });
    await ok({
      kind: 'collection',
      slug: 'articles',
      id: 'a2',
      user,
      data: { title: 'Other', slug: 'other', status: 'draft', linkGroups: [{ id: 'x1' }] }
    });

    expect(await editRow('collection:articles:a1/linkGroups/x1', 'label', 'Taken')).toBeNull();
    expect(await editRow('block:cards:b-other/cards/c1', 'title', 'Taken')).toBeNull();
    expect(await editRow('block:cards:b-cards/cards/c1/links/l2', 'label', 'Taken')).toBeNull();
    expect(await editRow('block:cards:b-cards/cards/nope', 'title', 'Taken')).toBeNull();
    expect(await editRow('block:cards:b-cards/heading/c1', 'title', 'Taken')).toBeNull();
    expect(await db.select().from(schema.collection_articles_link_groups)).toMatchObject([
      { id: 'x1', label: null }
    ]);
  });

  it('finds the fields of the row a path ends at', () => {
    const target: EditTarget = { kind: 'block', slug: 'cards', id: 'b', locale: null };
    expect(Object.keys(rows.rowFields(target, [{ field: 'cards', id: 'c' }]) ?? {})).toEqual([
      'title',
      'image',
      'links'
    ]);
    expect(rows.rowFields(target, [{ field: 'heading', id: 'c' }])).toBeNull();
  });
});

describe('choices', () => {
  const select = { options: [{ label: 'Left', value: 'left' }, 'right'] };

  it('reads options given as objects or plain strings', () => {
    expect(choiceOptions(select.options)).toEqual([
      { label: 'Left', value: 'left' },
      { label: 'right', value: 'right' }
    ]);
    expect(choiceOptions(undefined)).toEqual([]);
  });

  it('shows stored values the way the page edits them', () => {
    expect(storedChoice('boolean', 1)).toBe('true');
    expect(storedChoice('boolean', null)).toBe('false');
    expect(storedChoice('date', '2026-03-03')).toBe('2026-03-03');
    expect(storedChoice('date', new Date('2026-03-03T00:00:00Z'))).toBe('2026-03-03');
    expect(storedChoice('select', null)).toBe('');
  });

  it('takes only what the field allows, and clears an empty select or date', () => {
    expect(choiceInput('boolean', {}, 'true')).toBe(true);
    expect(choiceInput('boolean', {}, 'false')).toBe(false);
    expect(choiceInput('boolean', {}, 'yes')).toBeUndefined();
    expect(choiceInput('select', select, 'right')).toBe('right');
    expect(choiceInput('select', select, 'up')).toBeUndefined();
    expect(choiceInput('select', select, '')).toBeNull();
    expect(choiceInput('date', {}, '2026-03-10')).toBe('2026-03-10');
    expect(choiceInput('date', {}, '10.03.2026')).toBeUndefined();
    expect(choiceInput('date', {}, ['2026-03-10'])).toBeUndefined();
  });
});
