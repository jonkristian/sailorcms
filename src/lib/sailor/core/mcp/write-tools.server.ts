// The write tools. Every change goes through the save module, so it is
// checked, indexed for search and recorded as a revision like an admin save.
// Publishing is held back unless the token carries `content:publish`: see
// `guardPublished`.

import { can } from '../security.server';
import { saveEntity } from '../content/save.server';
import { restoreRevision, revisionItem } from '../content/revisions.server';
import { definitionSlugs, fieldsOf } from '../content/definitions';
import { publishedItems, restoreItems } from '../content/trash.server';
import { ToolError, type McpTool } from './protocol';
import {
  IDS_PROPERTY,
  KIND_ENUM,
  contentType,
  currentUser,
  guardPublished,
  hasStatus,
  idsArg,
  isFlat,
  mayPublish,
  objectArg,
  requireItem,
  requiredString,
  saved,
  stringArg
} from './tool-kit.server';
import { getAudienceConfig } from '../settings/audiences';
import { audiencesOf } from '../content/audiences';

const DATA_DESCRIPTION =
  'Field values by name, in the shape describe_type gives and get_item returns. Fields left out are not changed. Lists (arrays, blocks, many-to-many relations, files, tags) are replaced whole.';

const LOCALE_PROPERTY = {
  type: 'string',
  description: 'For localized types: the translation to write. Defaults to the default language.'
};

const createItem: McpTool = {
  name: 'create_item',
  title: 'Create an item',
  description:
    'Create an item in a collection or a list global. It is created as a draft unless the token may publish. The slug is made from the title when left out. Returns the new id.',
  inputSchema: {
    type: 'object',
    properties: {
      kind: KIND_ENUM,
      slug: { type: 'string' },
      data: { type: 'object', description: DATA_DESCRIPTION },
      locale: LOCALE_PROPERTY
    },
    required: ['kind', 'slug', 'data'],
    additionalProperties: false
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
  access: ['create', 'content'],
  async run(args) {
    const { kind, slug } = contentType(args);
    if (isFlat(kind, slug)) {
      throw new ToolError(`"${slug}" is a single item: change it with update_item.`);
    }
    const data = { ...objectArg(args, 'data') };
    checkBlockTypes(data);
    if (hasStatus(kind, slug)) {
      data.status ??= 'draft';
      if (data.status !== 'draft' && !mayPublish()) {
        throw new ToolError('Only drafts can be created without the content:publish scope.');
      }
    }
    const locale = stringArg(args, 'locale') ?? null;
    const { itemId } = saved(
      await saveEntity({
        kind,
        slug,
        data,
        locale,
        user: currentUser(),
        allow: { create: true, update: false }
      })
    );
    return { kind, slug, id: itemId, ...(locale ? { locale } : {}), status: data.status ?? null };
  }
};

/** The save keeps only blocks of a known type, so an unknown one is refused here, not dropped. */
function checkBlockTypes(data: Record<string, unknown>): void {
  if (!Array.isArray(data.blocks)) return;
  const known = definitionSlugs('block');
  for (const block of data.blocks) {
    const type = (block as { blockType?: unknown } | null)?.blockType;
    if (typeof type !== 'string' || !known.includes(type)) {
      throw new ToolError(
        `Unknown blockType ${JSON.stringify(type)}. Block types: ${known.join(', ')}.`
      );
    }
    checkAudiences((block as { content?: Record<string, unknown> }).content?.audiences);
  }
}

/** A block's audiences must be configured sides; a stray value would hide it from everyone. */
function checkAudiences(value: unknown): void {
  const given = audiencesOf(value);
  if (given.length === 0) return;
  const config = getAudienceConfig();
  if (!config) {
    throw new ToolError('This site has no audiences (content.audiences), so blocks take none.');
  }
  const sides = config.options.map((o) => o.value);
  const unknown = given.filter((v) => !sides.includes(v));
  if (unknown.length) {
    throw new ToolError(
      `Unknown audience ${unknown.map((v) => JSON.stringify(v)).join(', ')}. Audiences: ${sides.join(', ')}. Leave it empty for everyone.`
    );
  }
}

const updateItem: McpTool = {
  name: 'update_item',
  title: 'Update an item',
  description:
    'Change some fields of an item, or of a "flat" global (leave out id). With a locale the item has no translation in yet, this adds that translation. Published items can only be changed with the content:publish scope, and so can status.',
  inputSchema: {
    type: 'object',
    properties: {
      kind: KIND_ENUM,
      slug: { type: 'string' },
      id: { type: 'string' },
      data: { type: 'object', description: DATA_DESCRIPTION },
      locale: LOCALE_PROPERTY,
      updatedAt: {
        type: 'string',
        description:
          "The updatedAt get_item returned. If someone saved the item since, the update is refused so their changes aren't lost: get the item again and redo the change on top of theirs."
      }
    },
    required: ['kind', 'slug', 'data'],
    additionalProperties: false
  },
  annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
  access: ['update', 'content'],
  async run(args) {
    const { kind, slug } = contentType(args);
    const flat = isFlat(kind, slug);
    const id = flat ? slug : requiredString(args, 'id');
    if (!flat) await requireItem(kind, slug, id);
    const data = objectArg(args, 'data');
    checkBlockTypes(data);
    const locale = stringArg(args, 'locale') ?? null;
    const status = await guardPublished(kind, slug, id, locale, data.status);
    if (status === null && hasStatus(kind, slug) && data.status === undefined) {
      // A new translation starts as a draft, like a new item
      data.status = 'draft';
    }
    const result = saved(
      await saveEntity({
        kind,
        slug,
        id,
        data,
        locale,
        user: currentUser(),
        allow: { create: can('create', 'content'), update: true },
        expected: stringArg(args, 'updatedAt') ?? null
      })
    );
    return {
      kind,
      slug,
      id,
      ...(locale ? { locale } : {}),
      updated: Object.keys(data),
      updatedAt: result.updatedAt.toISOString()
    };
  }
};

const setStatus: McpTool = {
  name: 'set_status',
  title: 'Publish or unpublish',
  description:
    "Set an item's status, such as publishing a draft. Needs the content:publish scope. For localized types this sets one translation's status.",
  inputSchema: {
    type: 'object',
    properties: {
      kind: KIND_ENUM,
      slug: { type: 'string' },
      id: { type: 'string' },
      status: { type: 'string', description: "One of the type's statuses, see describe_type" },
      locale: LOCALE_PROPERTY
    },
    required: ['kind', 'slug', 'id', 'status'],
    additionalProperties: false
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
  access: ['update', 'content'],
  async run(args) {
    if (!mayPublish()) throw new ToolError('Changing status needs the content:publish scope.');
    const { kind, slug } = contentType(args);
    const id = requiredString(args, 'id');
    const status = requiredString(args, 'status');
    const options = (fieldsOf(kind, slug).status?.options ?? []) as { value: string }[];
    if (!options.length) throw new ToolError(`Items of "${slug}" have no status.`);
    if (!options.some((o) => o.value === status)) {
      throw new ToolError(`status must be one of: ${options.map((o) => o.value).join(', ')}.`);
    }
    await requireItem(kind, slug, id);
    const locale = stringArg(args, 'locale') ?? null;
    saved(
      await saveEntity({
        kind,
        slug,
        id,
        data: { status },
        locale,
        user: currentUser(),
        allow: { create: false, update: true }
      })
    );
    return { kind, slug, id, ...(locale ? { locale } : {}), status };
  }
};

const restoreRevisionTool: McpTool = {
  name: 'restore_revision',
  title: 'Restore a revision',
  description:
    'Put an item back the way a revision from list_revisions recorded it, status included. Every save is recorded, so the newest revision is the current state; the restore is recorded as a new one, so it can be undone by restoring the revision before it.',
  inputSchema: {
    type: 'object',
    properties: { id: { type: 'string', description: 'The revision id' } },
    required: ['id'],
    additionalProperties: false
  },
  annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
  access: ['update', 'content'],
  async run(args) {
    const id = requiredString(args, 'id');
    const item = await revisionItem(id);
    if ('error' in item) throw new ToolError(item.error);
    await guardPublished(item.kind, item.slug, item.itemId, item.locale, item.data.status);
    const user = currentUser();
    if (!user) throw new ToolError('Not signed in.');
    saved(await restoreRevision(id, user));
    return {
      kind: item.kind,
      slug: item.slug,
      id: item.itemId,
      ...(item.locale ? { locale: item.locale } : {}),
      restored: id
    };
  }
};

const restoreItemsTool: McpTool = {
  name: 'restore_items',
  title: 'Restore deleted items',
  description:
    'Take items of a collection or list global out of the trash (list_items with deleted: true shows them). They come back at the top level, after the other items. Restoring a published item puts it back on the site, so that needs the content:publish scope.',
  inputSchema: {
    type: 'object',
    properties: { kind: KIND_ENUM, slug: { type: 'string' }, ids: IDS_PROPERTY },
    required: ['kind', 'slug', 'ids'],
    additionalProperties: false
  },
  annotations: { readOnlyHint: false, idempotentHint: true },
  access: ['update', 'content'],
  async run(args) {
    const { kind, slug } = contentType(args);
    if (isFlat(kind, slug)) throw new ToolError(`"${slug}" is a single item and can't be deleted.`);
    const ids = idsArg(args);
    const held = mayPublish() ? new Set<string>() : await publishedItems(kind, slug, ids);
    const restored = await restoreItems(
      kind,
      slug,
      ids.filter((id) => !held.has(id))
    );
    return {
      restored,
      notInTrash: ids.filter((id) => !held.has(id) && !restored.includes(id)),
      ...(held.size ? { needsPublishScope: [...held] } : {})
    };
  }
};

export const writeTools: McpTool[] = [
  createItem,
  updateItem,
  setStatus,
  restoreRevisionTool,
  restoreItemsTool
];
