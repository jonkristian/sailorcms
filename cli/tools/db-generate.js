// Database schema generation
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
import pluralize from 'pluralize';

export function registerDbGenerate(program) {
  program
    .command('db:generate')
    .description(
      'Regenerate generated/schema.ts and types.ts from templates (types-only subset of db:update — does not run drizzle-kit generate or migrations)'
    )
    .action(async () => {
      try {
        console.log('Generating database schema...');

        // If we're in a regular Node.js environment (not tsx/bun), restart with tsx
        if (!process.env.TSX && !process.execPath.includes('bun')) {
          const { execSync } = await import('child_process');
          const path = await import('path');
          const __dirname = path.dirname(new URL(import.meta.url).pathname);
          const dbGeneratePath = path.join(__dirname, 'db-generate.js');

          execSync(`npx tsx ${dbGeneratePath}`, {
            cwd: process.cwd(),
            stdio: 'inherit',
            env: { ...process.env, TSX: '1' }
          });
          return;
        }

        await generateSchema();
      } catch (error) {
        console.error('❌ Error generating schema:', error.message);
        process.exit(1);
      }
    });
}

async function generateSchema() {
  const targetDir = process.cwd();

  // Check required files exist in consumer project
  const requiredFiles = [
    'src/lib/sailor/templates/blocks/index.ts',
    'src/lib/sailor/templates/collections/index.ts',
    'src/lib/sailor/templates/globals/index.ts',
    'drizzle.config.ts'
  ];

  for (const file of requiredFiles) {
    if (!fs.existsSync(path.join(targetDir, file))) {
      throw new Error(`Required file missing: ${file}. Please run "npx sailor core:init" first.`);
    }
  }

  // Dynamically import from the consumer project's template files
  const blockDefinitionsModule = await import(
    pathToFileURL(path.join(targetDir, 'src/lib/sailor/templates/blocks/index.ts')).href
  );
  const collectionDefinitionsModule = await import(
    pathToFileURL(path.join(targetDir, 'src/lib/sailor/templates/collections/index.ts')).href
  );
  const globalDefinitionsModule = await import(
    pathToFileURL(path.join(targetDir, 'src/lib/sailor/templates/globals/index.ts')).href
  );
  const settingsModule = await import(
    pathToFileURL(path.join(targetDir, 'src/lib/sailor/templates/settings.ts')).href
  );

  // Import CMS utilities from the package (sailor's admin code lives in
  // node_modules/sailorcms/ in consumers; in sailor's own dev, the same
  // relative path resolves to the repo's src/lib/sailor/).
  const __dirname = path.dirname(new URL(import.meta.url).pathname);
  const pkgRoot = path.join(__dirname, '..', '..');
  const typesModule = await import(
    pathToFileURL(path.join(pkgRoot, 'src/lib/sailor/core/types.ts')).href
  );
  const adapterFactoryModule = await import(
    pathToFileURL(path.join(pkgRoot, 'src/lib/sailor/core/db/adapter-factory.ts')).href
  );
  const stringUtilsModule = await import(
    pathToFileURL(path.join(pkgRoot, 'src/lib/sailor/core/utils/string.ts')).href
  );
  const storage = await import(
    pathToFileURL(path.join(pkgRoot, 'src/lib/sailor/core/content/storage.ts')).href
  );

  // Extract the exports
  const { blockDefinitions } = blockDefinitionsModule;
  const { collectionDefinitions } = collectionDefinitionsModule;
  const { globalDefinitions } = globalDefinitionsModule;
  const { settings } = settingsModule;
  const { CORE_FIELDS, BLOCK_CORE_FIELDS, SEO_FIELDS, FIELD_TS_TYPES } = typesModule;
  // Block groups config lives in settings.ts (blocks.groups) — the single source
  // of truth. Default enabled; fields default to none (a structural group with
  // no settings) when not declared.
  // Opt-in: block grouping turns on when `blocks.groups` is declared in
  // settings.ts (and not explicitly disabled). Omit the block → feature off
  // (no block_groups table, no editor UI). Single source of truth, no surprise.
  const groupSettings = settings?.blocks?.groups;
  const groupsEnabled = groupSettings != null && groupSettings.enabled !== false;
  const groupFields = groupsEnabled ? (groupSettings.fields ?? {}) : {};
  const { createDatabaseAdapter } = adapterFactoryModule;
  const { toSnakeCase } = stringUtilsModule;

  // Get database adapter for schema generation
  const adapter = await createDatabaseAdapter();

  // Import the schema generator from the CLI tools directory
  const { SchemaGenerator } = await import(
    pathToFileURL(path.join(__dirname, 'generator/schema.js')).href
  );

  // `SAILOR_TRANSITIONAL_LOCALIZED` is the env-var hook used by `db:update`'s
  // two-phase flip flow. Comma-separated entity slugs in this set get the
  // transitional schema (relaxed full main + _locales) so the data-copy
  // migrator has somewhere to read from; entities not in the set get the
  // steady-state shape (identity-only main + _locales). Empty / unset means
  // all localized entities emit in steady state.
  const transitionalLocalized = new Set(
    (process.env.SAILOR_TRANSITIONAL_LOCALIZED ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );

  const generator = new SchemaGenerator(
    adapter,
    { globalDefinitions, collectionDefinitions, blockDefinitions, groupFields, groupsEnabled },
    { CORE_FIELDS, BLOCK_CORE_FIELDS, SEO_FIELDS },
    { toSnakeCase, storage },
    { transitionalLocalized }
  );

  const schemaContent = await generator.generateSchema();

  assertNoReverseColumns(schemaContent, {
    globalDefinitions,
    collectionDefinitions,
    blockDefinitions
  });

  const generatedDir = path.join(targetDir, 'src/lib/sailor/generated');
  if (!fs.existsSync(generatedDir)) {
    fs.mkdirSync(generatedDir, { recursive: true });
  }
  const schemaPath = path.join(generatedDir, 'schema.ts');
  fs.writeFileSync(schemaPath, schemaContent);

  // Also generate additional files
  generateTypes(targetDir, {
    globalDefinitions,
    collectionDefinitions,
    blockDefinitions,
    CORE_FIELDS,
    SEO_FIELDS,
    FIELD_TS_TYPES
  });

  generateFieldConfigs(targetDir, {
    globalDefinitions,
    collectionDefinitions,
    blockDefinitions,
    CORE_FIELDS,
    SEO_FIELDS
  });

  generateSettings(targetDir, { settings });

  generateBlockGroups(targetDir, { groupFields, groupsEnabled });

  generateIcons(targetDir, { globalDefinitions, collectionDefinitions, blockDefinitions });

  generateRelations(targetDir, {
    globalDefinitions,
    collectionDefinitions,
    blockDefinitions,
    toSnakeCase
  });
}

/**
 * A `reverse` field must never produce a column.
 *
 * Column emission is spread across six loops — one per entity type, twice over
 * for the localized and non-localized main tables — and each needs its own
 * skip. Missing one does not fail loudly: the field falls through to the
 * default branch and becomes a `text` column, which is a second place to store
 * the relation and exactly the drift a reverse field exists to avoid. This
 * checks the emitted schema instead of trusting that every site was found.
 */
function assertNoReverseColumns(
  schemaContent,
  { globalDefinitions, collectionDefinitions, blockDefinitions }
) {
  const sources = [
    ['collection', collectionDefinitions || {}],
    ['global', globalDefinitions || {}],
    ['block', blockDefinitions || {}]
  ];

  for (const [prefix, definitions] of sources) {
    for (const [slug, definition] of Object.entries(definitions)) {
      const reverseFields = Object.entries(definition.fields || {})
        .filter(([, def]) => def?.type === 'reverse')
        .map(([name]) => name);
      if (reverseFields.length === 0) continue;

      for (const table of [`${prefix}_${slug}`, `${prefix}_${slug}_locales`]) {
        const match = schemaContent.match(
          new RegExp(`export const ${table} = \\w+\\('${table}', \\{([\\s\\S]*?)\\n\\}\\)`)
        );
        if (!match) continue;
        for (const field of reverseFields) {
          if (new RegExp(`\\n\\s+${field}:`).test(match[1])) {
            throw new Error(
              `Reverse field '${field}' on ${prefix} '${slug}' produced a column on '${table}'. ` +
                `A reverse field reads another entity's relation and must emit no column — ` +
                `a column-emission branch in cli/tools/generator/entities/ is missing its skip.`
            );
          }
        }
      }
    }
  }
}

/**
 * Emit `generated/relations.ts` — every many-to-many in the project, indexed
 * both by its owner and by its target.
 *
 * A `reverse` field names one forward relation and reads the junction that
 * relation already owns. Resolving that at runtime would mean parsing the
 * `schema` JSON column on every type row and caching the result, which is a
 * second reading of template structure plus a cache to invalidate. Emitting it
 * costs nothing extra: a template edit already requires `db:update`, and doing
 * it here means a `reverse` pointing at a relation that does not exist fails
 * during generation rather than silently returning an empty array at runtime.
 */
function generateRelations(
  targetDir,
  { globalDefinitions, collectionDefinitions, blockDefinitions, toSnakeCase }
) {
  const forward = {};

  const sources = [
    ['collection', collectionDefinitions || {}],
    ['global', globalDefinitions || {}],
    ['block', blockDefinitions || {}]
  ];

  for (const [ownerType, definitions] of sources) {
    for (const [ownerSlug, definition] of Object.entries(definitions)) {
      for (const [field, def] of Object.entries(definition.fields || {})) {
        if (def?.type !== 'relation' || def?.relation?.type !== 'many-to-many') continue;
        const relation = def.relation;
        const targetType = relation.targetGlobal ? 'global' : 'collection';
        const targetSlug = relation.targetGlobal || relation.targetCollection;
        if (!targetSlug) continue;

        forward[`${ownerType}:${ownerSlug}:${field}`] = {
          ownerType,
          ownerSlug,
          field,
          // Mirrors `createJunctionTable`: the owner column comes from the
          // owning table's prefix.
          junction: relation.through || `junction_${ownerSlug}_${toSnakeCase(field)}`,
          ownerKey: `${ownerType}_id`,
          targetType,
          targetSlug
        };
      }
    }
  }

  const byTarget = {};
  for (const relation of Object.values(forward)) {
    const key = `${relation.targetType}:${relation.targetSlug}`;
    (byTarget[key] ||= []).push(relation);
  }

  // Validate every `reverse` declaration while both halves are in hand.
  for (const [ownerType, definitions] of sources) {
    for (const [ownerSlug, definition] of Object.entries(definitions)) {
      for (const [field, def] of Object.entries(definition.fields || {})) {
        if (def?.type !== 'reverse') continue;
        const spec = def.reverse || {};
        const fromType = spec.fromCollection
          ? 'collection'
          : spec.fromGlobal
            ? 'global'
            : spec.fromBlock
              ? 'block'
              : null;
        const fromSlug = spec.fromCollection || spec.fromGlobal || spec.fromBlock;
        const where = `${ownerType} '${ownerSlug}' field '${field}'`;

        if (!fromType || !spec.field) {
          throw new Error(
            `${where}: a reverse field needs fromCollection/fromGlobal/fromBlock and field.`
          );
        }
        const match = forward[`${fromType}:${fromSlug}:${spec.field}`];
        if (!match) {
          throw new Error(
            `${where}: no many-to-many '${spec.field}' on ${fromType} '${fromSlug}'.`
          );
        }
        if (match.targetType !== ownerType || match.targetSlug !== ownerSlug) {
          throw new Error(
            `${where}: '${fromSlug}.${spec.field}' points at ` +
              `${match.targetType} '${match.targetSlug}', not at this ${ownerType}.`
          );
        }
        // A localized owner keys its junction rows on the `_locales` row, while
        // the reverse reader and writer join the owner's main table. The field
        // would read empty, and edits made through it would land on main ids
        // that the owner's own editor never reads.
        const fromDefinitions = sources.find(([type]) => type === fromType)?.[1] || {};
        if (fromDefinitions[fromSlug]?.localized) {
          throw new Error(
            `${where}: ${fromType} '${fromSlug}' is localized, and reverse fields ` +
              `cannot read relations owned by a localized ${fromType} yet.`
          );
        }
      }
    }
  }

  const content = [
    '// Auto-generated relation index for Sailor CMS',
    '// This file is automatically generated - do not edit manually',
    '',
    'export type ForwardRelation = {',
    "  ownerType: 'collection' | 'global' | 'block';",
    '  ownerSlug: string;',
    '  field: string;',
    '  junction: string;',
    '  ownerKey: string;',
    "  targetType: 'collection' | 'global';",
    '  targetSlug: string;',
    '};',
    '',
    '/** Every many-to-many, keyed by `${ownerType}:${ownerSlug}:${field}`. */',
    'export const forwardRelations: Record<string, ForwardRelation> = ' +
      JSON.stringify(forward, null, 2) +
      ';',
    '',
    '/** The same relations grouped by what they point at, keyed by `${targetType}:${targetSlug}`. */',
    'export const relationsByTarget: Record<string, ForwardRelation[]> = ' +
      JSON.stringify(byTarget, null, 2) +
      ';',
    ''
  ].join('\n');

  const generatedDir = path.join(targetDir, 'src/lib/sailor/generated');
  if (!fs.existsSync(generatedDir)) {
    fs.mkdirSync(generatedDir, { recursive: true });
  }
  fs.writeFileSync(path.join(generatedDir, 'relations.ts'), content);
}

/**
 * Emit `generated/block-groups.ts` with the block-group setting field
 * definitions, so the admin UI (BlockGroupContainer) can render them via
 * FieldRenderer and the persist/load helpers can derive the column list.
 */
function generateBlockGroups(targetDir, { groupFields, groupsEnabled }) {
  const generatedDir = path.join(targetDir, 'src/lib/sailor/generated');
  if (!fs.existsSync(generatedDir)) fs.mkdirSync(generatedDir, { recursive: true });
  const content = `// AUTO-GENERATED by sailor db:update — do not edit by hand.
// Block group settings (from settings.ts blocks.groups, or core defaults).
export const blockGroupsEnabled = ${groupsEnabled ? 'true' : 'false'};

// The table only exists in schema.ts when groups are enabled; re-exported here
// so callers never reference a schema export that may be missing.
${groupsEnabled ? "export { blockGroups as blockGroupsTable } from './schema';" : 'export const blockGroupsTable = null;'}

export const blockGroupFields = ${JSON.stringify(groupFields, null, 2)} as Record<string, any>;

export const blockGroupColumns = Object.keys(blockGroupFields);
`;
  fs.writeFileSync(path.join(generatedDir, 'block-groups.ts'), content);
}

/**
 * Scan all template definitions for `icon: 'Name'` declarations and emit
 * `generated/icons.ts` with explicit named imports from `@lucide/svelte`.
 * Only icons templates actually use get bundled, so consumers don't pay the
 * ~120KB cost of bundling the full Lucide barrel.
 */
function generateIcons(targetDir, { globalDefinitions, collectionDefinitions, blockDefinitions }) {
  const iconNames = new Set();
  const collect = (defs) => {
    for (const def of Object.values(defs || {})) {
      if (def && typeof def.icon === 'string' && /^[A-Z][A-Za-z0-9]*$/.test(def.icon)) {
        iconNames.add(def.icon);
      }
    }
  };
  collect(globalDefinitions);
  collect(collectionDefinitions);
  collect(blockDefinitions);

  const sorted = [...iconNames].sort();

  const lines = [
    '// Auto-generated Lucide icon registry for Sailor CMS',
    '// This file is automatically generated - do not edit manually.',
    "// Templates that declare `icon: 'Name'` end up here so tree-shaking keeps",
    '// the admin bundle small. Re-run `npx sailor db:update` after changing icons.',
    ''
  ];
  if (sorted.length > 0) {
    lines.push(`import { ${sorted.join(', ')} } from '@lucide/svelte';`);
    lines.push('');
    lines.push('export const templateIcons: Record<string, any> = {');
    for (const name of sorted) lines.push(`  ${name},`);
    lines.push('};');
  } else {
    lines.push('// (no template icons declared yet)');
    lines.push('export const templateIcons: Record<string, any> = {};');
  }
  lines.push('');

  const generatedDir = path.join(targetDir, 'src/lib/sailor/generated');
  if (!fs.existsSync(generatedDir)) fs.mkdirSync(generatedDir, { recursive: true });
  fs.writeFileSync(path.join(generatedDir, 'icons.ts'), lines.join('\n'));
}

function generateFieldConfigs(
  targetDir,
  { globalDefinitions, collectionDefinitions, blockDefinitions, CORE_FIELDS, SEO_FIELDS }
) {
  const fieldConfigs = {
    collections: {},
    globals: {},
    blocks: {}
  };

  // Process collections
  for (const [slug, definition] of Object.entries(collectionDefinitions)) {
    const mergedFields = mergeWithCoreFields(
      definition.fields || {},
      definition.skipCoreFields || false,
      definition.options || {},
      false,
      { CORE_FIELDS, SEO_FIELDS }
    );

    fieldConfigs.collections[slug] = {
      name: definition.name,
      slug,
      description: definition.description,
      icon: definition.icon,
      localized: definition.localized === true,
      options: definition.options,
      fields: mergedFields
    };
  }

  // Process globals
  for (const [slug, definition] of Object.entries(globalDefinitions)) {
    const isFlat = definition.dataType === 'flat';
    const mergedFields = mergeWithCoreFields(
      definition.fields || {},
      definition.skipCoreFields || false,
      {}, // globals never get SEO fields
      isFlat,
      { CORE_FIELDS, SEO_FIELDS }
    );

    fieldConfigs.globals[slug] = {
      name: definition.name,
      slug,
      description: definition.description,
      icon: definition.icon,
      localized: definition.localized === true,
      dataType: definition.dataType,
      options: definition.options,
      fields: mergedFields
    };
  }

  // Process blocks
  for (const [slug, definition] of Object.entries(blockDefinitions)) {
    const mergedFields = mergeWithCoreFields(
      definition.fields || {},
      true, // blocks skip core fields by default
      definition.options || {},
      false,
      { CORE_FIELDS, SEO_FIELDS }
    );

    fieldConfigs.blocks[slug] = {
      name: definition.name,
      slug,
      description: definition.description,
      icon: definition.icon,
      category: definition.category,
      options: definition.options,
      fields: mergedFields
    };
  }

  const settingsContent = [
    '// Auto-generated field configurations for Sailor CMS',
    '// This file is automatically generated - do not edit manually',
    '',
    'export const fieldConfigurations = ' + JSON.stringify(fieldConfigs, null, 2) + ';',
    '',
    'export default fieldConfigurations;'
  ].join('\n');

  const generatedDir = path.join(targetDir, 'src/lib/sailor/generated');
  if (!fs.existsSync(generatedDir)) {
    fs.mkdirSync(generatedDir, { recursive: true });
  }
  const fieldsPath = path.join(generatedDir, 'fields.ts');
  fs.writeFileSync(fieldsPath, settingsContent);
}

function mergeWithCoreFields(
  templateFields,
  skipCoreFields = false,
  options = {},
  isFlat = false,
  { CORE_FIELDS, SEO_FIELDS }
) {
  if (skipCoreFields && !isFlat) {
    return templateFields;
  }

  // For flat globals, only include audit fields, not content-related fields
  if (isFlat) {
    const auditFields = {
      last_modified_by: CORE_FIELDS.last_modified_by
    };

    // Add template fields, handling override syntax for audit fields
    const mergedFields = { ...auditFields };
    for (const [key, fieldDef] of Object.entries(templateFields)) {
      const isInAuditFields = key in auditFields;

      if (isInAuditFields) {
        // Handle override syntax for audit fields
        if (fieldDef.override) {
          const { override, ...otherProps } = fieldDef;
          const baseField = auditFields[key];
          mergedFields[key] = { ...baseField, ...otherProps };
        } else {
          mergedFields[key] = fieldDef;
        }
      } else {
        mergedFields[key] = fieldDef;
      }
    }

    return mergedFields;
  }

  // Start with all core fields
  const mergedFields = { ...CORE_FIELDS };

  // SEO fields, matching the schema generator: collections with `options.seo`
  if (options.seo === true) {
    Object.assign(mergedFields, SEO_FIELDS);
  }

  // Add template fields, handling override syntax
  for (const [key, fieldDef] of Object.entries(templateFields)) {
    const isInCoreFields = key in CORE_FIELDS;
    const isInSeoFields = key in SEO_FIELDS;

    if (isInCoreFields || isInSeoFields) {
      // Handle override syntax for core/SEO fields
      if (fieldDef.override) {
        const { override, ...otherProps } = fieldDef;
        const baseField = isInCoreFields ? CORE_FIELDS[key] : SEO_FIELDS[key];
        mergedFields[key] = { ...baseField, ...otherProps };
      } else {
        mergedFields[key] = fieldDef;
      }
    } else {
      mergedFields[key] = fieldDef;
    }
  }

  return mergedFields;
}

/**
 * Convert a human-readable name to a valid TypeScript identifier.
 *
 * Splits on common separators (whitespace, em dash, en dash, hyphen,
 * underscore, period) and PascalCases the parts. Preserves Unicode letters
 * (`å`, `ø`, `æ`, etc. are valid TS identifier chars) but strips anything
 * that isn't a letter, digit, `$`, or `_`. Ensures the result starts with
 * a letter or underscore so it parses cleanly.
 *
 * Examples:
 *   'Hero Section'         → 'HeroSection'
 *   'Partnere—logobånd'    → 'PartnereLogobånd'    (em dash split, å kept)
 *   'Forespørselsskjema'   → 'Forespørselsskjema'  (ø kept as-is)
 *   '1st Block'            → 'Block'                (leading digit stripped)
 */
function toValidIdentifier(name) {
  const parts = String(name || '')
    .split(/[\s\-—–_.]+/)
    .filter(Boolean);
  const pascal = parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join('');
  // Strip anything that isn't a Unicode letter, digit, $, or _
  const cleaned = pascal.replace(/[^\p{L}\p{N}$_]/gu, '');
  // Identifiers can't start with a digit
  return cleaned.replace(/^\p{N}+/u, '') || 'Unnamed';
}

function generateTypes(
  targetDir,
  {
    globalDefinitions,
    collectionDefinitions,
    blockDefinitions,
    CORE_FIELDS,
    SEO_FIELDS,
    FIELD_TS_TYPES
  }
) {
  // Shared field-type → TS map (single source of truth in core/types.ts), read
  // by getTypeScriptType. Module-scoped so the recursive helper can reach it.
  fieldTsTypes = FIELD_TS_TYPES || {};
  const fieldConfigs = {
    collections: {},
    globals: {},
    blocks: {}
  };

  // Process collections
  for (const [slug, definition] of Object.entries(collectionDefinitions)) {
    const mergedFields = mergeWithCoreFields(
      definition.fields || {},
      definition.skipCoreFields || false,
      definition.options || {},
      false,
      { CORE_FIELDS, SEO_FIELDS }
    );

    fieldConfigs.collections[slug] = {
      name: definition.name,
      slug,
      description: definition.description,
      icon: definition.icon,
      typeName: definition.typeName,
      options: definition.options,
      fields: mergedFields
    };
  }

  // Process globals
  for (const [slug, definition] of Object.entries(globalDefinitions)) {
    const isFlat = definition.dataType === 'flat';
    const mergedFields = mergeWithCoreFields(
      definition.fields || {},
      definition.skipCoreFields || false,
      {}, // globals never get SEO fields
      isFlat,
      { CORE_FIELDS, SEO_FIELDS }
    );

    fieldConfigs.globals[slug] = {
      name: definition.name,
      slug,
      description: definition.description,
      icon: definition.icon,
      typeName: definition.typeName,
      dataType: definition.dataType,
      options: definition.options,
      fields: mergedFields
    };
  }

  // Process blocks
  for (const [slug, definition] of Object.entries(blockDefinitions)) {
    const mergedFields = mergeWithCoreFields(
      definition.fields || {},
      true, // blocks skip core fields by default
      definition.options || {},
      false,
      { CORE_FIELDS, SEO_FIELDS }
    );

    fieldConfigs.blocks[slug] = {
      name: definition.name,
      slug,
      description: definition.description,
      icon: definition.icon,
      typeName: definition.typeName,
      category: definition.category,
      options: definition.options,
      fields: mergedFields
    };
  }

  // Type-name precedence:
  //   1. `definition.typeName` (explicit override for edges like `settings`
  //      collective-noun, FAQ acronyms, or whenever the singularized slug
  //      reads wrong).
  //   2. Singularize the slug (collections + globals only — slugs are
  //      conventionally plural for those, singular type names match TS
  //      row-type conventions; block slugs are typically already singular).
  //   3. PascalCase, then suffix globals with `Global` and blocks with `Block`
  //      to namespace away from cross-kind slug collisions.
  const collectionTypeName = (config) =>
    config.typeName || toValidIdentifier(pluralize.singular(config.slug));
  const globalTypeName = (config) =>
    config.typeName || toValidIdentifier(pluralize.singular(config.slug)) + 'Global';
  const blockTypeName = (config) => config.typeName || toValidIdentifier(config.slug) + 'Block';

  // Slug → generated type name, so relation fields can emit their resolved
  // target type (see getTypeScriptType's 'relation' case).
  relationTargetTypeNames = { collection: {}, global: {} };
  for (const [slug, config] of Object.entries(fieldConfigs.collections)) {
    relationTargetTypeNames.collection[slug] = collectionTypeName(config);
  }
  for (const [slug, config] of Object.entries(fieldConfigs.globals)) {
    relationTargetTypeNames.global[slug] = globalTypeName(config);
  }

  const typeDefinitions = [];
  typeDefinitions.push('// Auto-generated types for Sailor CMS — do not edit manually.');
  typeDefinitions.push('//');
  typeDefinitions.push('// Naming rule: row types (collection / global) are singular and derived');
  typeDefinitions.push(
    '// from the slug — `posts` → `Post`, `categories` → `CategoryGlobal`. Block'
  );
  typeDefinitions.push('// types preserve the slug since a block often contains many of the named');
  typeDefinitions.push(
    '// thing — `features` → `FeaturesBlock` (one block listing many features).'
  );
  typeDefinitions.push('// Globals are suffixed `Global` and blocks `Block` so cross-kind slug');
  typeDefinitions.push(
    "// collisions can't happen and sailor's built-in `Settings` stays distinct."
  );
  typeDefinitions.push(
    "// Set `typeName: '…'` on a template definition to override the auto-derived name."
  );
  typeDefinitions.push('');

  // Generate collection types
  typeDefinitions.push('// Collection Types');
  for (const [slug, config] of Object.entries(fieldConfigs.collections)) {
    const typeName = collectionTypeName(config);

    // Start with core database fields that are always present
    const coreFields = ['  id: string;', '  created_at: Date;', '  updated_at: Date;'];

    const fields = Object.entries(config.fields)
      .map(([fieldName, fieldDef]) => {
        const tsType = getTypeScriptType(fieldDef);
        const optional = fieldDef.required !== true ? '?' : '';
        return `  ${fieldName}${optional}: ${tsType};`;
      })
      .join('\n');

    typeDefinitions.push(`export interface ${typeName} {`);
    typeDefinitions.push(coreFields.join('\n'));
    if (fields) {
      typeDefinitions.push(fields);
    }
    typeDefinitions.push('}');
    typeDefinitions.push('');
  }

  // Generate global types
  typeDefinitions.push('// Global Types');
  for (const [slug, config] of Object.entries(fieldConfigs.globals)) {
    const typeName = globalTypeName(config);

    // Start with core database fields that are always present
    const coreFields = ['  id: string;', '  created_at: Date;', '  updated_at: Date;'];

    const fields = Object.entries(config.fields)
      .map(([fieldName, fieldDef]) => {
        const tsType = getTypeScriptType(fieldDef);
        const optional = fieldDef.required !== true ? '?' : '';
        return `  ${fieldName}${optional}: ${tsType};`;
      })
      .join('\n');

    typeDefinitions.push(`export interface ${typeName} {`);
    typeDefinitions.push(coreFields.join('\n'));
    if (fields) {
      typeDefinitions.push(fields);
    }
    typeDefinitions.push('}');
    typeDefinitions.push('');
  }

  // Generate block types
  typeDefinitions.push('// Block Types');
  for (const [slug, config] of Object.entries(fieldConfigs.blocks)) {
    const typeName = blockTypeName(config);

    // Start with core database fields that are always present. The `blockType`
    // literal is the registry key (block slug) the runtime stamps on each block
    // (see loadBlocksForCollection) — it makes BlockTypes a discriminated union
    // so consumers can `switch (block.blockType)` with full narrowing.
    const coreFields = [
      `  blockType: '${slug}';`,
      '  id: string;',
      '  created_at: Date;',
      '  updated_at: Date;'
    ];

    const fields = Object.entries(config.fields)
      .map(([fieldName, fieldDef]) => {
        const tsType = getTypeScriptType(fieldDef);
        const optional = fieldDef.required !== true ? '?' : '';
        return `  ${fieldName}${optional}: ${tsType};`;
      })
      .join('\n');

    typeDefinitions.push(`export interface ${typeName} {`);
    typeDefinitions.push(coreFields.join('\n'));
    if (fields) {
      typeDefinitions.push(fields);
    }
    typeDefinitions.push('}');
    typeDefinitions.push('');
  }

  // Generate union types
  typeDefinitions.push('// Union Types');
  const collectionTypes = Object.values(fieldConfigs.collections)
    .map((config) => collectionTypeName(config))
    .join(' | ');
  if (collectionTypes) {
    typeDefinitions.push(`export type CollectionTypes = ${collectionTypes};`);
    typeDefinitions.push('');
  }

  const globalTypes = Object.values(fieldConfigs.globals)
    .map((config) => globalTypeName(config))
    .join(' | ');
  if (globalTypes) {
    typeDefinitions.push(`export type GlobalTypes = ${globalTypes};`);
    typeDefinitions.push('');
  }

  const blockTypes = Object.values(fieldConfigs.blocks)
    .map((config) => blockTypeName(config))
    .join(' | ');
  if (blockTypes) {
    typeDefinitions.push(`export type BlockTypes = ${blockTypes};`);
    typeDefinitions.push('');
  }

  // Add core table types
  typeDefinitions.push('// Core Table Types');
  typeDefinitions.push('export interface User {');
  typeDefinitions.push('  id: string;');
  typeDefinitions.push('  email: string;');
  typeDefinitions.push('  name?: string;');
  typeDefinitions.push('  password_hash: string;');
  typeDefinitions.push('  role: string;');
  typeDefinitions.push('  avatar?: string;');
  typeDefinitions.push('  image?: string;');
  typeDefinitions.push('  email_verified: boolean;');
  typeDefinitions.push('  status: string;');
  typeDefinitions.push('  last_login?: Date;');
  typeDefinitions.push('  // JSON-stringified preferences blob (date_format, locale, etc.).');
  typeDefinitions.push('  // Written by sailor-hooks; consumers read via JSON.parse.');
  typeDefinitions.push('  preferences?: string | null;');
  typeDefinitions.push('  created_at: Date;');
  typeDefinitions.push('  updated_at: Date;');
  typeDefinitions.push('}');
  typeDefinitions.push('');

  typeDefinitions.push('export interface File {');
  typeDefinitions.push('  id: string;');
  typeDefinitions.push('  name: string;');
  typeDefinitions.push('  original_name: string;');
  typeDefinitions.push('  mime_type: string;');
  typeDefinitions.push('  size: number;');
  typeDefinitions.push('  path: string;');
  typeDefinitions.push('  url?: string;');
  typeDefinitions.push('  original_path?: string | null;');
  typeDefinitions.push('  original_url?: string | null;');
  typeDefinitions.push('  // JSON ImageEdits; read with parseImageEdits().');
  typeDefinitions.push('  edits?: string | null;');
  typeDefinitions.push('  previous_copies?: string | null;');
  typeDefinitions.push('  width?: number;');
  typeDefinitions.push('  height?: number;');
  typeDefinitions.push('  alt_text?: string;');
  typeDefinitions.push('  alt?: string;');
  typeDefinitions.push('  description?: string;');
  typeDefinitions.push('  author: string;');
  typeDefinitions.push('  created_at: Date;');
  typeDefinitions.push('  updated_at: Date;');
  typeDefinitions.push('}');
  typeDefinitions.push('');

  typeDefinitions.push('export interface Tag {');
  typeDefinitions.push('  id: string;');
  typeDefinitions.push('  name: string;');
  typeDefinitions.push('  slug: string;');
  typeDefinitions.push('  color?: string;');
  typeDefinitions.push('  created_at: Date;');
  typeDefinitions.push('  updated_at: Date;');
  typeDefinitions.push('}');
  typeDefinitions.push('');

  typeDefinitions.push('export interface Settings {');
  typeDefinitions.push('  key: string;');
  typeDefinitions.push('  value: string;');
  typeDefinitions.push('  description?: string;');
  typeDefinitions.push('  category: string;');
  typeDefinitions.push('  source: string;');
  typeDefinitions.push('  created_at: Date;');
  typeDefinitions.push('  updated_at: Date;');
  typeDefinitions.push('}');
  typeDefinitions.push('');

  // Add collection definition types
  typeDefinitions.push('// Collection Definition Types');
  typeDefinitions.push('export interface CollectionDefinition {');
  typeDefinitions.push('  slug: string;');
  typeDefinitions.push('  name: { singular: string; plural: string };');
  typeDefinitions.push('  name_plural: string;');
  typeDefinitions.push('  description?: string;');
  typeDefinitions.push('  icon?: string;');
  typeDefinitions.push('  order?: number;');
  typeDefinitions.push(
    '  /** Override the generated TS interface name (defaults to `singular(slug)` PascalCased). */'
  );
  typeDefinitions.push('  typeName?: string;');
  typeDefinitions.push('  fields: Record<string, any>;');
  typeDefinitions.push('  options?: Record<string, any>;');
  typeDefinitions.push('}');
  typeDefinitions.push('');

  typeDefinitions.push('export interface GlobalDefinition {');
  typeDefinitions.push('  slug: string;');
  typeDefinitions.push('  name: { singular: string; plural: string };');
  typeDefinitions.push('  description?: string;');
  typeDefinitions.push('  icon?: string;');
  typeDefinitions.push('  order?: number;');
  typeDefinitions.push(
    '  /** Override the generated TS interface name (defaults to `singular(slug)` PascalCased + `Global` suffix). */'
  );
  typeDefinitions.push('  typeName?: string;');
  typeDefinitions.push('  data_type?: string;');
  typeDefinitions.push('  fields: Record<string, any>;');
  typeDefinitions.push('  options?: Record<string, any>;');
  typeDefinitions.push('}');
  typeDefinitions.push('');

  const typesContent = typeDefinitions.join('\n');
  const generatedDir = path.join(targetDir, 'src/lib/sailor/generated');
  if (!fs.existsSync(generatedDir)) {
    fs.mkdirSync(generatedDir, { recursive: true });
  }
  const typesPath = path.join(generatedDir, 'types.ts');
  fs.writeFileSync(typesPath, typesContent);
}

// Field-type → TS map, assigned from core/types.ts's FIELD_TS_TYPES at the start
// of generateTypes. The single source of truth lives there so this generator
// can't drift from the FieldType union.
let fieldTsTypes = {};

// Relation target slug → generated type name, keyed by kind. Assigned in
// generateTypes once the collection/global type names are known, so a relation
// field can emit its resolved target type (relations are loaded as full objects
// by default) instead of a bare id string.
let relationTargetTypeNames = { collection: {}, global: {} };

function getTypeScriptType(fieldDef) {
  const type = fieldDef.type || 'text';

  switch (type) {
    // Context-dependent types — refined from the field definition, so they
    // can't be a static map entry.
    case 'select':
    case 'radio':
      if (fieldDef.options && Array.isArray(fieldDef.options)) {
        return fieldDef.options
          .map((opt) => (typeof opt === 'object' ? `'${opt.value}'` : `'${opt}'`))
          .join(' | ');
      }
      return 'string';

    case 'relation': {
      // Relations resolve to full target objects by default (the loader swaps
      // the id for the object); many-to-many → array, one-to-one/one-to-many →
      // single. Emit the target's generated type when resolvable.
      const rel = fieldDef.relation;
      const targetName = rel?.targetCollection
        ? relationTargetTypeNames.collection[rel.targetCollection]
        : rel?.targetGlobal
          ? relationTargetTypeNames.global[rel.targetGlobal]
          : undefined;
      if (targetName) {
        return rel.type === 'many-to-many' ? `${targetName}[]` : targetName;
      }
      // Target present but not generated here → still an object at runtime.
      if (rel?.targetCollection || rel?.targetGlobal) {
        return rel.type === 'many-to-many' ? 'Record<string, any>[]' : 'Record<string, any>';
      }
      // No target to resolve — falls back to the raw id string.
      return 'string';
    }

    case 'reverse': {
      // A reverse field resolves to rows of the entity that *owns* the
      // relation, so the element type is that entity — the same information the
      // relation index already carries. Without this it emits `any[]` and the
      // panel's contents get no autocomplete.
      const spec = fieldDef.reverse;
      const ownerName = spec?.fromCollection
        ? relationTargetTypeNames.collection[spec.fromCollection]
        : spec?.fromGlobal
          ? relationTargetTypeNames.global[spec.fromGlobal]
          : undefined;
      if (ownerName) return `${ownerName}[]`;
      if (spec?.fromCollection || spec?.fromGlobal || spec?.fromBlock) {
        return 'Record<string, any>[]';
      }
      return 'any[]';
    }

    case 'array': {
      const itemType = fieldDef.items ? getTypeScriptType(fieldDef.items) : 'any';
      return `${itemType}[]`;
    }

    case 'object': {
      // Object fields nest under `properties` (see template field shape).
      const props = fieldDef.properties || fieldDef.fields;
      if (props && typeof props === 'object') {
        const body = Object.entries(props)
          .map(([k, def]) => `${k}${def.required !== true ? '?' : ''}: ${getTypeScriptType(def)}`)
          .join('; ');
        return body ? `{ ${body} }` : 'Record<string, any>';
      }
      return 'Record<string, any>';
    }

    case 'blocks':
      return 'any[]'; // Block array

    // Legacy aliases accepted in templates but not in the FieldType union.
    case 'url':
    case 'slug':
    case 'password':
      return 'string';
    case 'checkbox':
      return 'boolean';
    case 'datetime':
      return 'Date';
    case 'json':
      return 'Record<string, any>';

    // Everything else resolves from the shared FieldType → TS map.
    default:
      return fieldTsTypes[type] || 'any';
  }
}

function generateSettings(targetDir, { settings }) {
  const settingsContent = [
    '// Auto-generated settings for Sailor CMS',
    '// This file is automatically generated - do not edit manually',
    '',
    'export const settings = ' + JSON.stringify(settings || {}, null, 2) + ';',
    '',
    'export default settings;'
  ].join('\n');

  const generatedDir = path.join(targetDir, 'src/lib/sailor/generated');
  if (!fs.existsSync(generatedDir)) {
    fs.mkdirSync(generatedDir, { recursive: true });
  }
  const settingsPath = path.join(generatedDir, 'settings.ts');
  fs.writeFileSync(settingsPath, settingsContent);
}

// If called directly (not imported), run schema generation
if (import.meta.url === `file://${process.argv[1]}`) {
  generateSchema().catch((error) => {
    console.error('❌ Error generating schema:', error.message);
    process.exit(1);
  });
}
