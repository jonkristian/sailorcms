// The read tools: what content types exist, their fields, and their items.

import { and, count, desc } from 'drizzle-orm';
import type { FieldDefinition } from '../types';
import {
  definitionOf,
  definitionSlugs,
  fieldsOf,
  type DefinitionKind
} from '../content/definitions';
import type { FieldConfig } from '../content/storage';
import { listSource, resolveItem } from '../content/rows.server';
import { RevisionsService } from '../services/revisions.server';
import { loadStoredItem } from '../content/stored-item.server';
import { findSearchMatches, uniqueItems } from '../services/search-query.server';
import { timestampToDate } from '../utils/date';
import { ToolError, type McpTool } from './protocol';
import { objectSchema } from './field-schema';
import { getAudienceConfig } from '../settings/audiences';
import { audiencesOf } from '../content/audiences';
import {
  KIND_ENUM,
  STATUS_ENUM,
  contentType,
  currentUser,
  intArg,
  isFlat,
  requiredString,
  stringArg
} from './tool-kit.server';

const listTypes: McpTool = {
  name: 'list_types',
  title: 'List content types',
  description:
    "List the site's content types: collections (many items, such as posts or pages), globals (site-wide content, a single item or a list), and blocks (sections placed on collection items). Start here to learn what content exists.",
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  annotations: { readOnlyHint: true },
  access: ['read', 'content'],
  async run() {
    const collections = definitionsOf('collection');
    const globals = definitionsOf('global');
    const blocks = definitionsOf('block');
    return {
      collections: collections.map((c) => ({
        slug: c.slug,
        name: c.name.plural,
        description: c.description,
        localized: c.localized === true,
        hasBlocks: c.options?.blocks !== false
      })),
      globals: globals.map((g) => ({
        slug: g.slug,
        name: g.name.plural,
        description: g.description,
        dataType: g.dataType,
        localized: g.localized === true
      })),
      blocks: blocks.map((b) => ({
        slug: b.slug,
        name: b.name,
        description: b.description,
        category: b.category ?? null
      }))
    };
  }
};

/**
 * Every generated definition of a kind with `slug` set to its key: the slug
 * content is stored and saved under, which for blocks can differ from the
 * template's own (`latest-posts` is keyed `latest_posts`).
 */
function definitionsOf(kind: DefinitionKind): FieldConfig[] {
  return definitionSlugs(kind).map((slug) => ({ ...definitionOf(kind, slug), slug }));
}

const describeType: McpTool = {
  name: 'describe_type',
  title: 'Describe a content type',
  description:
    "The fields of a collection, global or block as JSON Schema: the shape get_item returns an item's data in, and the shape to send back when changing it. For collections with blocks, also the block types that can be placed on its items, each with the schema of its content.",
  inputSchema: {
    type: 'object',
    properties: {
      kind: { type: 'string', enum: ['collection', 'global', 'block'] },
      slug: { type: 'string', description: 'From list_types' }
    },
    required: ['kind', 'slug'],
    additionalProperties: false
  },
  annotations: { readOnlyHint: true },
  access: ['read', 'content'],
  async run(args) {
    const kind = requiredString(args, 'kind');
    const slug = requiredString(args, 'slug');
    if (kind !== 'collection' && kind !== 'global' && kind !== 'block') {
      throw new ToolError('kind must be "collection", "global" or "block".');
    }
    const definition = definitionOf(kind, slug);
    if (!definition) {
      throw new ToolError(`There is no ${kind} "${slug}". Call list_types to see them.`);
    }
    const fields = fieldsOf(kind, slug) as Record<string, FieldDefinition>;
    const result: Record<string, unknown> = {
      kind,
      slug,
      localized: definition.localized === true,
      ...(kind === 'global' ? { dataType: definition.dataType } : {}),
      fields: objectSchema(fields)
    };
    if (kind === 'collection' && definition.options?.blocks !== false) {
      const blocks = definitionsOf('block');
      result.blocks = {
        description:
          'An item\'s blocks are its "blocks" list: [{ id, blockType, content }], in page order. Sending blocks replaces the whole list: blocks left out are removed, and a block without an id is added. Keep the id of blocks you keep.',
        types: Object.fromEntries(
          blocks.map((block) => [
            block.slug,
            {
              name: block.name,
              description: block.description,
              content: blockContentSchema(block.slug)
            }
          ])
        )
      };
    }
    return result;
  }
};

const search: McpTool = {
  name: 'search',
  title: 'Search content',
  description:
    'Full-text search across collection items and globals, drafts included. Returns one hit per item, best match first, with its kind, slug and id for get_item.',
  inputSchema: {
    type: 'object',
    properties: {
      query: { type: 'string' },
      collections: {
        type: 'array',
        items: { type: 'string' },
        description: 'Only these collections'
      },
      globals: { type: 'array', items: { type: 'string' }, description: 'Only these globals' },
      status: { ...STATUS_ENUM, description: 'Collections only. Defaults to all.' },
      locale: { type: 'string', description: 'Only this translation of localized types' },
      limit: { type: 'integer', minimum: 1, maximum: 50, default: 20 },
      offset: { type: 'integer', minimum: 0, default: 0 }
    },
    required: ['query'],
    additionalProperties: false
  },
  annotations: { readOnlyHint: true },
  access: ['read', 'content'],
  async run(args) {
    const query = requiredString(args, 'query');
    const list = (name: string) =>
      Array.isArray(args[name]) ? (args[name] as unknown[]).map(String) : undefined;
    const limit = Math.max(1, intArg(args, 'limit', 20, 50));
    const offset = intArg(args, 'offset', 0, Number.MAX_SAFE_INTEGER);
    const matches = uniqueItems(
      await findSearchMatches(query, {
        status: stringArg(args, 'status') ?? 'all',
        scope: { collections: list('collections'), globals: list('globals') },
        locale: stringArg(args, 'locale')
      })
    );
    return {
      total: matches.length,
      items: matches.slice(offset, offset + limit).map((m) => ({
        kind: m.entity_type,
        slug: m.entity_name,
        id: m.entity_id,
        title: m.title,
        status: m.status,
        locale: m.locale,
        updatedAt: m.updated_at.toISOString(),
        excerpt: m.searchable_text.slice(0, 200)
      }))
    };
  }
};

const listItems: McpTool = {
  name: 'list_items',
  title: 'List items',
  description:
    'The items of a collection or a list global, most recently updated first: id, title, slug, status and parent. With deleted: true, the items in the trash, which restore_items brings back. Use get_item for an item\'s content. A global of dataType "flat" has a single item: read it with get_item instead.',
  inputSchema: {
    type: 'object',
    properties: {
      kind: KIND_ENUM,
      slug: { type: 'string' },
      status: { ...STATUS_ENUM, description: 'Defaults to all' },
      locale: {
        type: 'string',
        description:
          'For localized types: list titles in this language, falling back to the default'
      },
      deleted: {
        type: 'boolean',
        description: 'Items in the trash instead, most recently deleted first'
      },
      limit: { type: 'integer', minimum: 1, maximum: 200, default: 50 },
      offset: { type: 'integer', minimum: 0, default: 0 }
    },
    required: ['kind', 'slug'],
    additionalProperties: false
  },
  annotations: { readOnlyHint: true },
  access: ['read', 'content'],
  async run(args) {
    const { kind, slug } = contentType(args);
    if (isFlat(kind, slug)) {
      throw new ToolError(`"${slug}" is a single item: read it with get_item.`);
    }
    const status = stringArg(args, 'status');
    const source = listSource(kind, slug, {
      locale: stringArg(args, 'locale'),
      missing: 'fallback',
      status: status === 'all' ? undefined : status,
      deleted: args.deleted === true ? 'only' : 'live'
    });
    if (!source) throw new ToolError(`"${slug}" has no stored items.`);
    const { main, column } = source;
    const where = and(...source.where);
    const order =
      args.deleted === true ? main.deleted_at : (column('updated_at') ?? main.updated_at);
    const limit = Math.max(1, intArg(args, 'limit', 50, 200));
    const offset = intArg(args, 'offset', 0, Number.MAX_SAFE_INTEGER);
    const [totals, rows] = await Promise.all([
      source.from({ total: count() }).where(where),
      source
        .from({
          id: main.id,
          title: column('title'),
          slug: column('slug'),
          status: column('status'),
          parentId: column('parent_id'),
          updatedAt: column('updated_at') ?? main.updated_at,
          deletedAt: main.deleted_at,
          isFallback: source.isFallback
        })
        .where(where)
        .orderBy(desc(order))
        .limit(limit)
        .offset(offset)
    ]);
    return {
      total: Number(totals[0]?.total ?? 0),
      items: rows.map((row: Record<string, unknown>) => ({
        id: row.id,
        title: row.title ?? null,
        slug: row.slug ?? null,
        status: row.status ?? null,
        parentId: row.parentId ?? null,
        updatedAt: timestampToDate(row.updatedAt)?.toISOString() ?? null,
        ...(row.deletedAt ? { deletedAt: timestampToDate(row.deletedAt)?.toISOString() } : {}),
        ...(Number(row.isFallback) ? { untranslated: true } : {})
      }))
    };
  }
};

/**
 * A block type's content schema. `audiences` is a list of the configured sides, and
 * left out when the site has none.
 */
function blockContentSchema(slug: string) {
  const schema = objectSchema(fieldsOf('block', slug) as Record<string, FieldDefinition>);
  const properties = schema.properties as Record<string, unknown>;
  const config = getAudienceConfig();
  if (!config) {
    delete properties.audiences;
  } else {
    properties.audiences = {
      type: 'array',
      items: { type: 'string', enum: config.options.map((o) => o.value) },
      title: config.label ?? 'Shown to',
      description: `The sides of the site the block is shown to (${config.options
        .map((o) => `${o.value}: ${o.label}`)
        .join(', ')}). Empty or left out shows it to everyone.`
    };
  }
  return schema;
}

/** Blocks with their audiences as lists, as describe_type gives them, or without when the site has none. */
function withAudienceLists(blocks: unknown): unknown {
  if (!Array.isArray(blocks)) return blocks;
  const configured = !!getAudienceConfig();
  return blocks.map((block) => {
    const content = block?.content;
    if (!content || typeof content !== 'object' || !('audiences' in content)) return block;
    const { audiences, ...rest } = content;
    return {
      ...block,
      content: configured ? { ...rest, audiences: audiencesOf(audiences) } : rest
    };
  });
}

/** Keys of the stored item that aren't content: timestamps, ids of other rows, editor state. */
const ITEM_KEYS_KEPT = new Set(['id', 'blocks', 'blockGroups']);

const getItem: McpTool = {
  name: 'get_item',
  title: 'Get an item',
  description:
    'An item\'s full content as the editor saves it: its fields and, for collections, its blocks. describe_type explains each field. For a global of dataType "flat", leave out id.',
  inputSchema: {
    type: 'object',
    properties: {
      kind: KIND_ENUM,
      slug: { type: 'string' },
      id: { type: 'string', description: 'From list_items or search' },
      locale: {
        type: 'string',
        description: 'For localized types. Defaults to the default language.'
      }
    },
    required: ['kind', 'slug'],
    additionalProperties: false
  },
  annotations: { readOnlyHint: true },
  access: ['read', 'content'],
  async run(args) {
    const { kind, slug } = contentType(args);
    const id = isFlat(kind, slug) ? slug : requiredString(args, 'id');
    const locale = stringArg(args, 'locale') ?? null;
    const stored = await loadStoredItem(kind, slug, id, locale, currentUser());
    if (!stored) {
      throw new ToolError(
        locale
          ? `There is no ${slug} item "${id}" in ${locale}.`
          : `There is no ${slug} item "${id}".`
      );
    }
    const fields = fieldsOf(kind, slug);
    const data = Object.fromEntries(
      Object.entries(stored.data).filter(([key]) => key in fields || ITEM_KEYS_KEPT.has(key))
    );
    for (const key of ['author', 'sort', 'last_modified_by']) delete data[key];
    if ('blocks' in data) data.blocks = withAudienceLists(data.blocks);
    return {
      kind,
      slug,
      id: (stored.data.id as string) ?? id,
      ...(locale ? { locale } : {}),
      updatedAt: timestampToDate(stored.data.updated_at)?.toISOString() ?? null,
      data
    };
  }
};

const listRevisions: McpTool = {
  name: 'list_revisions',
  title: 'List revisions',
  description:
    "An item's saved versions, newest first, with the title and status each recorded. Restore one with restore_revision. For localized types, one translation's history.",
  inputSchema: {
    type: 'object',
    properties: {
      kind: KIND_ENUM,
      slug: { type: 'string' },
      id: { type: 'string', description: 'Leave out for a global of dataType "flat"' },
      locale: {
        type: 'string',
        description: 'For localized types. Defaults to the default language.'
      },
      limit: { type: 'integer', minimum: 1, maximum: 50, default: 20 }
    },
    required: ['kind', 'slug'],
    additionalProperties: false
  },
  annotations: { readOnlyHint: true },
  access: ['read', 'content'],
  async run(args) {
    const { kind, slug } = contentType(args);
    const id = isFlat(kind, slug) ? slug : requiredString(args, 'id');
    const locale = stringArg(args, 'locale') ?? null;
    const item = await resolveItem(kind, slug, { id }, { locale, missing: 'strict' });
    if (!item)
      throw new ToolError(`There is no ${slug} item "${id}"${locale ? ` in ${locale}` : ''}.`);
    const summaries = await RevisionsService.list({
      entityType: `${kind}:${slug}`,
      entityId: item.localeId ?? item.itemId,
      limit: Math.max(1, intArg(args, 'limit', 20, 50))
    });
    const revisions = await Promise.all(summaries.map((r) => RevisionsService.get(r.id)));
    return {
      revisions: revisions.filter(Boolean).map((r) => ({
        id: r!.id,
        createdAt: r!.created_at.toISOString(),
        createdBy: r!.created_by,
        viaToken: r!.token_id !== null,
        title: r!.data.title ?? null,
        status: r!.data.status ?? null
      }))
    };
  }
};

export const readTools: McpTool[] = [
  listTypes,
  describeType,
  search,
  listItems,
  getItem,
  listRevisions
];
