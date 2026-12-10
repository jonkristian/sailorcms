// Personal access tokens: a user creates one for an MCP client, which then
// acts as that user, limited further by the token's scopes. Only the secret's
// hash is stored; the secret itself is shown once, at creation.

import { createHash, randomBytes } from 'crypto';
import { and, desc, eq } from 'drizzle-orm';
import { db } from './db/index.server';
import { apiTokens, users } from '$sailor/generated/schema';
import { parseScopes, type TokenScope } from './permissions';
import { generateUUID } from './utils/common';

const SECRET_PREFIX = 'sl_';
/** How stale `last_used_at` may get before a request updates it. */
const TOUCH_AFTER_MS = 5 * 60 * 1000;

export interface TokenSummary {
  id: string;
  name: string;
  prefix: string;
  scopes: TokenScope[];
  lastUsedAt: Date | null;
  expiresAt: Date | null;
  createdAt: Date;
}

/** The user a valid token acts as, shaped like `locals.user`. */
export interface TokenUser {
  id: string;
  email: string;
  name: string;
  role: string;
  image: string | null;
  preferences: string | null;
}

function hashSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

function summary(row: typeof apiTokens.$inferSelect): TokenSummary {
  let scopes: unknown;
  try {
    scopes = JSON.parse(row.scopes);
  } catch {
    scopes = [];
  }
  return {
    id: row.id,
    name: row.name,
    prefix: row.prefix,
    scopes: parseScopes(scopes),
    lastUsedAt: row.last_used_at ?? null,
    expiresAt: row.expires_at ?? null,
    createdAt: row.created_at
  };
}

/** Create a token for `userId`. Returns its secret, which is not stored and can't be shown again. */
export async function createToken(input: {
  userId: string;
  name: string;
  scopes: TokenScope[];
  expiresAt: Date | null;
}): Promise<{ secret: string; token: TokenSummary }> {
  const secret = SECRET_PREFIX + randomBytes(32).toString('base64url');
  const row = {
    id: generateUUID(),
    user_id: input.userId,
    name: input.name.trim().slice(0, 100) || 'Token',
    token_hash: hashSecret(secret),
    prefix: secret.slice(0, SECRET_PREFIX.length + 6),
    scopes: JSON.stringify(parseScopes(input.scopes)),
    last_used_at: null,
    expires_at: input.expiresAt,
    created_at: new Date()
  };
  await db.insert(apiTokens).values(row);
  return { secret, token: summary(row) };
}

/** A user's tokens, newest first. */
export async function listTokens(userId: string): Promise<TokenSummary[]> {
  const rows = await db
    .select()
    .from(apiTokens)
    .where(eq(apiTokens.user_id, userId))
    .orderBy(desc(apiTokens.created_at));
  return rows.map(summary);
}

/** Delete one of `userId`'s tokens. Returns whether there was one to delete. */
export async function revokeToken(id: string, userId: string): Promise<boolean> {
  const deleted = await db
    .delete(apiTokens)
    .where(and(eq(apiTokens.id, id), eq(apiTokens.user_id, userId)))
    .returning({ id: apiTokens.id });
  return deleted.length > 0;
}

/**
 * The user and scopes behind a secret, or null when the secret is unknown,
 * expired, or its user is gone or banned.
 */
export async function resolveToken(
  secret: string
): Promise<{ user: TokenUser; tokenId: string; scopes: TokenScope[] } | null> {
  if (!secret.startsWith(SECRET_PREFIX)) return null;
  const [row] = await db
    .select()
    .from(apiTokens)
    .where(eq(apiTokens.token_hash, hashSecret(secret)))
    .limit(1);
  if (!row) return null;
  if (row.expires_at && row.expires_at.getTime() <= Date.now()) return null;

  const [user] = await db.select().from(users).where(eq(users.id, row.user_id)).limit(1);
  if (!user || user.banned) return null;

  if (!row.last_used_at || Date.now() - row.last_used_at.getTime() > TOUCH_AFTER_MS) {
    await db.update(apiTokens).set({ last_used_at: new Date() }).where(eq(apiTokens.id, row.id));
  }

  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name ?? '',
      role: user.role ?? 'user',
      image: user.image ?? null,
      preferences: user.preferences ?? null
    },
    tokenId: row.id,
    scopes: summary(row).scopes
  };
}
