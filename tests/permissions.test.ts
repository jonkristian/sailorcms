import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ROLES,
  permits,
  resolveRoles,
  statementOf
} from '../src/lib/sailor/core/permissions';

describe('permits', () => {
  it('grants what the role declares and nothing else', () => {
    expect(permits(DEFAULT_ROLES, 'editor', 'update', 'content')).toBe(true);
    expect(permits(DEFAULT_ROLES, 'editor', 'read', 'settings')).toBe(true);
    expect(permits(DEFAULT_ROLES, 'editor', 'update', 'settings')).toBe(false);
    expect(permits(DEFAULT_ROLES, 'user', 'create', 'content')).toBe(false);
  });

  it('denies a missing or unknown role', () => {
    expect(permits(DEFAULT_ROLES, undefined, 'read', 'content')).toBe(false);
    expect(permits(DEFAULT_ROLES, '', 'read', 'content')).toBe(false);
    expect(permits(DEFAULT_ROLES, 'ghost', 'read', 'content')).toBe(false);
  });

  it('accepts any of several comma-separated roles', () => {
    expect(permits(DEFAULT_ROLES, 'user, admin', 'update', 'users')).toBe(true);
    expect(permits(DEFAULT_ROLES, 'user,editor', 'update', 'users')).toBe(false);
  });
});

describe('resolveRoles', () => {
  it('uses the defaults when nothing is declared', () => {
    expect(resolveRoles(undefined)).toEqual(DEFAULT_ROLES);
  });

  it('replaces a declared role whole and keeps the others', () => {
    const roles = resolveRoles({
      definitions: {
        editor: { name: 'Editor', description: '', permissions: { content: ['read'] } },
        moderator: { name: 'Moderator', description: '', permissions: { content: ['update'] } }
      }
    });
    expect(permits(roles, 'editor', 'update', 'content')).toBe(false);
    expect(permits(roles, 'editor', 'read', 'files')).toBe(false);
    expect(permits(roles, 'moderator', 'update', 'content')).toBe(true);
    expect(permits(roles, 'admin', 'update', 'settings')).toBe(true);
    expect(roles.defaultRole).toBe('user');
  });
});

describe('statementOf', () => {
  it('lists every action each resource has in any role', () => {
    const statement = statementOf(DEFAULT_ROLES);
    expect(statement.settings.sort()).toEqual(['read', 'update']);
    expect(statement.users.sort()).toEqual(['create', 'delete', 'read', 'update']);
  });
});
