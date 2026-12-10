// Database seeding tool
import { eq } from 'drizzle-orm';
import crypto from 'crypto';
import { getConsumerSchemaOrFail } from '../utils.js';
import { pathToFileURL } from 'url';
import { existsSync } from 'fs';
import path from 'path';
import { createCliDbOrFail } from '../utils.js';

let db = null;
let blockTypes, collectionTypes, globalTypes;
let blockDefinitions, collectionDefinitions, globalDefinitions, settings;
async function getDb() {
  if (db) return db;
  const targetDir = process.cwd();
  db = await createCliDbOrFail(targetDir);
  const schema = await getConsumerSchemaOrFail(targetDir);
  blockTypes = schema.blockTypes;
  collectionTypes = schema.collectionTypes;
  globalTypes = schema.globalTypes;

  // Load template definitions from consumer project only; abort if missing
  const templatesDir = path.join(targetDir, 'src', 'lib', 'sailor', 'templates');
  if (!existsSync(templatesDir)) {
    throw new Error(
      'Sailor templates not found in your project (src/lib/sailor/templates). Run "npx sailor core:init" first.'
    );
  }

  async function tryImportTemplates() {
    // Templates are always TypeScript files
    function getTemplatePath(relativePath) {
      const tsPath = path.join(templatesDir, relativePath + '.ts');

      if (existsSync(tsPath)) {
        return pathToFileURL(tsPath).href;
      } else {
        throw new Error(`Template file not found: ${tsPath}`);
      }
    }

    const consumerBlocks = getTemplatePath('blocks/index');
    const consumerCollections = getTemplatePath('collections/index');
    const consumerGlobals = getTemplatePath('globals/index');
    const consumerSettings = getTemplatePath('settings');

    const [b, c, g, s] = await Promise.all([
      import(consumerBlocks),
      import(consumerCollections),
      import(consumerGlobals),
      import(consumerSettings)
    ]);
    return {
      blockDefinitions: b.blockDefinitions,
      collectionDefinitions: c.collectionDefinitions,
      globalDefinitions: g.globalDefinitions,
      settings: s.settings
    };
  }

  const t = await tryImportTemplates();
  blockDefinitions = t.blockDefinitions;
  collectionDefinitions = t.collectionDefinitions;
  globalDefinitions = t.globalDefinitions;
  settings = t.settings;

  return db;
}

// Seed registry tables
export async function seedRegistry() {
  try {
    const database = await getDb();

    await database.transaction(async (tx) => {
      // Get existing block types
      const existingBlockTypes = await tx.select({ slug: blockTypes.slug }).from(blockTypes);
      const existingSlugs = new Set(existingBlockTypes.map((bt) => bt.slug));

      // Seed block types
      for (const [slug, definition] of Object.entries(blockDefinitions)) {
        const now = new Date();
        await tx
          .insert(blockTypes)
          .values({
            id: crypto.randomUUID(),
            name: definition.name,
            slug,
            description: definition.description || '',
            created_at: now,
            updated_at: now
          })
          .onConflictDoUpdate({
            target: blockTypes.slug,
            set: {
              name: definition.name,
              description: definition.description || '',
              updated_at: now
            }
          });
      }

      // Remove block types that no longer exist
      for (const existingSlug of existingSlugs) {
        if (!Object.prototype.hasOwnProperty.call(blockDefinitions, existingSlug)) {
          await tx.delete(blockTypes).where(eq(blockTypes.slug, existingSlug));
        }
      }

      // Get existing collection types
      const existingCollectionTypes = await tx
        .select({ slug: collectionTypes.slug })
        .from(collectionTypes);
      const existingCollectionSlugs = new Set(existingCollectionTypes.map((ct) => ct.slug));

      // Seed collection types — `sort` reflects template insertion order from
      // the consumer's templates/collections/index.ts so sidebar order is
      // author-controlled and stable across re-seeds (an explicit `order` on
      // the template definition overrides). Without this, sidebar order would
      // chase `updated_at` and shuffle on every seed.
      let collectionIndex = 0;
      for (const [slug, definition] of Object.entries(collectionDefinitions)) {
        // `access` rides the options blob — a single column already wired
        // through getCollectionType. Reader: JSON.parse(row.options).access.
        const options = JSON.stringify({
          ...(definition.options || {}),
          ...(definition.access !== undefined ? { access: definition.access } : {})
        });
        const sort = typeof definition.order === 'number' ? definition.order : collectionIndex;
        const now = new Date();
        await tx
          .insert(collectionTypes)
          .values({
            id: crypto.randomUUID(),
            name_singular: definition.name.singular,
            name_plural: definition.name.plural,
            slug,
            description: definition.description || '',
            icon: definition.icon || null,
            options,
            sort,
            created_at: now,
            updated_at: now
          })
          .onConflictDoUpdate({
            target: collectionTypes.slug,
            set: {
              name_singular: definition.name.singular,
              name_plural: definition.name.plural,
              description: definition.description || '',
              icon: definition.icon || null,
              options,
              sort,
              updated_at: now
            }
          });
        collectionIndex++;
      }

      // Remove collection types that no longer exist
      for (const existingSlug of existingCollectionSlugs) {
        if (!Object.prototype.hasOwnProperty.call(collectionDefinitions, existingSlug)) {
          await tx.delete(collectionTypes).where(eq(collectionTypes.slug, existingSlug));
        }
      }

      // Get existing global types
      const existingGlobalTypes = await tx.select({ slug: globalTypes.slug }).from(globalTypes);
      const existingGlobalSlugs = new Set(existingGlobalTypes.map((gt) => gt.slug));

      // Seed global types — same `sort` rule as collections (above).
      let globalIndex = 0;
      for (const [slug, definition] of Object.entries(globalDefinitions)) {
        // `access` rides the options blob — a single column already wired
        // through getGlobalType. Reader: JSON.parse(row.options).access.
        const options = JSON.stringify({
          ...(definition.options || {}),
          ...(definition.access !== undefined ? { access: definition.access } : {})
        });
        const sort = typeof definition.order === 'number' ? definition.order : globalIndex;
        const now = new Date();
        await tx
          .insert(globalTypes)
          .values({
            id: crypto.randomUUID(),
            name_singular: definition.name.singular,
            name_plural: definition.name.plural,
            slug,
            description: definition.description || '',
            icon: definition.icon || null,
            data_type: definition.dataType,
            options,
            sort,
            created_at: now,
            updated_at: now
          })
          .onConflictDoUpdate({
            target: globalTypes.slug,
            set: {
              name_singular: definition.name.singular,
              name_plural: definition.name.plural,
              description: definition.description || '',
              icon: definition.icon || null,
              options,
              sort,
              updated_at: now
            }
          });
        globalIndex++;
      }

      // Remove global types that no longer exist
      for (const existingSlug of existingGlobalSlugs) {
        if (!Object.prototype.hasOwnProperty.call(globalDefinitions, existingSlug)) {
          await tx.delete(globalTypes).where(eq(globalTypes.slug, existingSlug));
        }
      }
    });
  } catch (error) {
    console.error('✗ Error seeding registry tables:', error);
    throw error;
  }
}

// Main seed function that runs everything
export async function seedAll() {
  try {
    await seedRegistry();
  } catch (error) {
    console.error('❌ Seeding failed:', error);
    throw error;
  }
}

export function registerDbSeed(program) {
  program
    .command('db:seed')
    .description('Seed database with collections, blocks, and globals from templates')
    .action(async () => {
      try {
        console.log('Seeding database from templates...');
        await seedAll();
        console.log('✅ Database seeded successfully!');
      } catch (error) {
        console.error('❌ Error seeding database:', error.message);
        process.exit(1);
      }
    });
}

// Run if this file is executed directly (use more reliable detection)
if (process.argv[1] && process.argv[1].endsWith('db-seed.js')) {
  seedAll()
    .then(() => {
      process.exit(0);
    })
    .catch((error) => {
      console.error('✗ Error:', error);
      process.exit(1);
    });
}
