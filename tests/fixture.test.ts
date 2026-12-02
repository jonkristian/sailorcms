import { describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { createFixtureDb, fieldConfigurations } from './helpers/fixture';

describe('fixture project', () => {
  it('creates every generated table in a fresh database', async () => {
    const db = await createFixtureDb();
    const result = await db.run(
      sql`SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`
    );
    const tables = result.rows.map((row) => row.name);
    expect(tables).toEqual(
      expect.arrayContaining([
        'collection_articles_link_groups_links',
        'collection_guides_locales',
        'global_faq_locales',
        'junction_faq_related_topics',
        'block_cards_cards_links',
        'block_groups'
      ])
    );
  });

  it('exposes the fixture field definitions', () => {
    expect(fieldConfigurations.collections.guides.localized).toBe(true);
    expect(fieldConfigurations.globals.nav.dataType).toBe('relational');
  });
});
