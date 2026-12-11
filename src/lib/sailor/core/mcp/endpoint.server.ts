// The MCP endpoint, answered from the hooks like Better Auth's routes. A
// request signs in with a personal access token (`Authorization: Bearer sl_…`)
// and acts as its user: `locals.security` allows what the user's role allows
// and the token's scopes open up, so every `can()` in the tools applies both.

import type { RequestEvent } from '@sveltejs/kit';
import { SystemSettingsService } from '../services/settings.server';
import { roleCan } from '../security.server';
import { scopesAllow, TOKEN_SCOPES } from '../permissions';
import { resolveToken } from '../tokens.server';
import { handleMcpRequest } from './protocol';
import { mcpTools } from './tools.server';

export const MCP_PATH = '/sailor/api/mcp';
export const MCP_ENABLED_SETTING = 'mcp.enabled';

const INSTRUCTIONS =
  'This is the content of a website managed with Sailor CMS. Call list_types to see which collections, globals and blocks exist, describe_type for the fields of one, then list_items, search and get_item to read content.';

/** The endpoint's full URL on the site at `origin`. */
export function mcpUrl(origin: string): string {
  return new URL(MCP_PATH, origin).href;
}

export async function isMcpEnabled(): Promise<boolean> {
  return (await SystemSettingsService.getSetting(MCP_ENABLED_SETTING)) === 'true';
}

export async function handleMcp(event: RequestEvent): Promise<Response> {
  if (!(await isMcpEnabled())) return new Response('Not found', { status: 404 });

  const header = event.request.headers.get('authorization') ?? '';
  const secret = header.match(/^Bearer\s+(\S+)$/i)?.[1];
  const resolved = secret ? await resolveToken(secret) : null;
  if (!resolved) {
    return new Response(JSON.stringify({ error: 'A valid access token is required' }), {
      status: 401,
      headers: { 'content-type': 'application/json', 'www-authenticate': 'Bearer' }
    });
  }

  const { user, tokenId, scopes } = resolved;
  event.locals.user = user;
  event.locals.token = { id: tokenId, scopes };
  event.locals.security = {
    hasPermission: (action, resource) =>
      roleCan(user.role, action, resource) && scopesAllow(scopes, action, resource)
  };

  const unavailable = mcpTools
    .filter((tool) => tool.access && !event.locals.security.hasPermission(...tool.access))
    .map((tool) => {
      const [action, resource] = tool.access!;
      if (!roleCan(user.role, action, resource))
        return `${tool.name} (the ${user.role} role can't ${action} ${resource})`;
      const scope = TOKEN_SCOPES.find((s) => scopesAllow([s], action, resource));
      return `${tool.name} (needs a token with the ${scope} scope)`;
    });
  const notes = [
    `You act as ${user.name || user.email} (role: ${user.role}). This token's scopes: ${scopes.join(', ') || 'none'}.`,
    scopes.includes('content:publish')
      ? ''
      : 'Without content:publish, new items are saved as drafts, and published items, statuses and redirects cannot be changed: a person publishes in the admin.',
    unavailable.length
      ? `Not available to this token: ${unavailable.join('; ')}. The user creates tokens under Account in the admin.`
      : ''
  ].filter(Boolean);
  return handleMcpRequest(event.request, {
    name: 'sailor',
    version: '1.0.0',
    instructions: [INSTRUCTIONS, ...notes].join(' '),
    tools: mcpTools,
    allows: event.locals.security.hasPermission
  });
}
