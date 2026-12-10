import { command, getRequestEvent, query } from '$app/server';
import { error } from '@sveltejs/kit';
import { createToken, listTokens, revokeToken } from 'sailorcms/core/tokens.server';
import { parseScopes } from 'sailorcms/core/permissions';

const DAY_MS = 24 * 60 * 60 * 1000;

function signedInUserId(): string {
  const { locals } = getRequestEvent();
  // Tokens manage tokens only from an admin session, never from another token.
  if (!locals.user || locals.token) error(401, 'Not signed in');
  return locals.user.id;
}

export const listMyTokens = query(async () => listTokens(signedInUserId()));

/** Returns the new token's secret, which can't be shown again. */
export const createMyToken = command(
  'unchecked',
  async (input: { name: string; scopes: string[]; expiresInDays: number | null }) => {
    const userId = signedInUserId();
    const scopes = parseScopes(input.scopes);
    if (scopes.length === 0) error(400, 'Pick at least one scope');
    const days = Number(input.expiresInDays);
    const expiresAt = days > 0 ? new Date(Date.now() + days * DAY_MS) : null;
    const { secret } = await createToken({
      userId,
      name: String(input.name ?? ''),
      scopes,
      expiresAt
    });
    await listMyTokens().refresh();
    return { secret };
  }
);

export const revokeMyToken = command('unchecked', async ({ id }: { id: string }) => {
  await revokeToken(String(id), signedInUserId());
  await listMyTokens().refresh();
});
