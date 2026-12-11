// The redirect tools: see the redirects and the broken links visitors hit,
// and fix them. Changing a redirect changes where visitors land, so it needs
// publishing rights, like changing published content.

import {
  STATUS_CODES,
  deleteBrokenLinks,
  deleteRedirects,
  listBrokenLinks,
  listRedirects,
  redirectToSuggestions,
  saveRedirect,
  setBrokenLinksIgnored,
  type RedirectProblem,
  type SuggestionFilter
} from '../redirects/manage.server';
import { ToolError, type McpTool } from './protocol';
import {
  IDS_PROPERTY,
  currentUser,
  idsArg,
  intArg,
  mayPublish,
  requiredString,
  stringArg
} from './tool-kit.server';

function requirePublish() {
  if (!mayPublish()) {
    throw new ToolError(
      'Redirects change where visitors land, so changing them needs the content:publish scope. Ask the user to make the change, or to create a token with that scope.'
    );
  }
}

const PAGE_PROPERTIES = {
  search: { type: 'string', description: 'Matches the paths' },
  limit: { type: 'integer', minimum: 1, maximum: 100, default: 50 },
  offset: { type: 'integer', minimum: 0, default: 0 }
};

function page(args: Record<string, unknown>) {
  return {
    search: stringArg(args, 'search'),
    limit: Math.max(1, intArg(args, 'limit', 50, 100)),
    offset: intArg(args, 'offset', 0, Number.MAX_SAFE_INTEGER)
  };
}

const PROBLEMS: Record<RedirectProblem, string> = {
  from_invalid: 'from must be a path on this site, such as /old-page, and not under /sailor.',
  to_invalid: 'to must be a path on this site or a full http(s) address.',
  same: 'A redirect cannot go to the path it comes from.',
  exists: 'There is already a redirect from this path. Change that one by its id.',
  loop: 'The target redirects back to this path, which would send visitors in a circle.'
};

const listRedirectsTool: McpTool = {
  name: 'list_redirects',
  title: 'List redirects',
  description:
    'Redirects from old site paths to new paths or addresses, newest first. Source "auto" ones were added when a published page\'s URL changed, "import" ones by the WordPress importer.',
  inputSchema: { type: 'object', properties: PAGE_PROPERTIES, additionalProperties: false },
  annotations: { readOnlyHint: true },
  access: ['read', 'content'],
  async run(args) {
    const { items, total } = await listRedirects(page(args));
    return { total, redirects: items };
  }
};

const saveRedirectTool: McpTool = {
  name: 'save_redirect',
  title: 'Add or change a redirect',
  description:
    'Send visitors from an old path to a new path on this site or a full address. It applies only where the site has no page of its own. Pass id to change an existing redirect. A target that redirects on is followed, so redirects never chain.',
  inputSchema: {
    type: 'object',
    properties: {
      id: { type: 'string', description: 'To change an existing redirect' },
      from: { type: 'string', description: 'The old path, such as /old-page' },
      to: { type: 'string', description: 'A path such as /new-page, or https://…' },
      status: {
        type: 'integer',
        enum: [...STATUS_CODES],
        default: 301,
        description: '301 for moved for good, 302 for for now'
      },
      active: { type: 'boolean', default: true }
    },
    required: ['from', 'to'],
    additionalProperties: false
  },
  annotations: { readOnlyHint: false, idempotentHint: true },
  access: ['update', 'content'],
  async run(args) {
    requirePublish();
    const result = await saveRedirect(
      {
        id: stringArg(args, 'id'),
        from: requiredString(args, 'from'),
        to: requiredString(args, 'to'),
        status: args.status === undefined ? 301 : Number(args.status),
        active: args.active !== false
      },
      currentUser()?.id ?? null
    );
    if ('problem' in result) throw new ToolError(PROBLEMS[result.problem]);
    return { saved: true };
  }
};

const deleteRedirectsTool: McpTool = {
  name: 'delete_redirects',
  title: 'Delete redirects',
  description: 'Remove redirects by id. Their old paths answer 404 again.',
  inputSchema: {
    type: 'object',
    properties: { ids: IDS_PROPERTY },
    required: ['ids'],
    additionalProperties: false
  },
  annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
  access: ['update', 'content'],
  async run(args) {
    requirePublish();
    return { deleted: await deleteRedirects(idsArg(args)) };
  }
};

const SUGGESTIONS: SuggestionFilter[] = ['exact', 'strong', 'fuzzy', 'none'];

const listBrokenLinksTool: McpTool = {
  name: 'list_broken_links',
  title: 'List broken links',
  description:
    'Site paths visitors opened that answered 404, most visited first, with the page that linked there when known and a suggested target: "exact" (a live page with the same last segment), "strong" or "fuzzy" (a page whose address reads alike). Fix them with update_broken_links or save_redirect.',
  inputSchema: {
    type: 'object',
    properties: {
      ...PAGE_PROPERTIES,
      ignored: { type: 'boolean', description: 'The ignored ones instead of the open ones' },
      suggestion: {
        type: 'string',
        enum: SUGGESTIONS,
        description: 'Only links with this kind of suggestion, or none'
      }
    },
    additionalProperties: false
  },
  annotations: { readOnlyHint: true },
  access: ['read', 'content'],
  async run(args) {
    const suggestion = stringArg(args, 'suggestion') as SuggestionFilter | undefined;
    if (suggestion && !SUGGESTIONS.includes(suggestion)) {
      throw new ToolError(`suggestion must be one of ${SUGGESTIONS.join(', ')}.`);
    }
    const { items, total } = await listBrokenLinks({
      ...page(args),
      ignored: args.ignored === true,
      suggestion
    });
    return { total, brokenLinks: items };
  }
};

const ACTIONS = ['redirect_to_suggestion', 'ignore', 'unignore', 'remove'];

const updateBrokenLinksTool: McpTool = {
  name: 'update_broken_links',
  title: 'Fix broken links',
  description:
    'Act on broken links by id: redirect_to_suggestion (each to its suggested target; links without one are left), ignore (hide paths not worth a redirect, such as bot probes), unignore, or remove (drop from the list; it comes back if visited again). Check suggestions before redirecting: fuzzy ones are guesses.',
  inputSchema: {
    type: 'object',
    properties: { ids: IDS_PROPERTY, action: { type: 'string', enum: ACTIONS } },
    required: ['ids', 'action'],
    additionalProperties: false
  },
  annotations: { readOnlyHint: false },
  access: ['update', 'content'],
  async run(args) {
    const ids = idsArg(args);
    const action = requiredString(args, 'action');
    switch (action) {
      case 'redirect_to_suggestion':
        requirePublish();
        return { redirected: await redirectToSuggestions(ids, currentUser()?.id ?? null) };
      case 'ignore':
      case 'unignore':
        await setBrokenLinksIgnored(ids, action === 'ignore');
        return { updated: ids.length };
      case 'remove':
        await deleteBrokenLinks(ids);
        return { removed: ids.length };
      default:
        throw new ToolError(`action must be one of ${ACTIONS.join(', ')}.`);
    }
  }
};

export const redirectTools: McpTool[] = [
  listRedirectsTool,
  saveRedirectTool,
  deleteRedirectsTool,
  listBrokenLinksTool,
  updateBrokenLinksTool
];
