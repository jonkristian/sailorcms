// Role-based permissions, as declared under `roles` in templates/settings.ts.
// Pure: the instance with the project's roles is `core/security.server.ts`.

import type { RoleSettings } from './settings/types';

/** Used when templates/settings.ts declares no roles. */
export const DEFAULT_ROLES: RoleSettings = {
  definitions: {
    user: {
      name: 'User',
      description: 'Basic authenticated user with read-only content access',
      permissions: { content: ['read'], files: ['read'] }
    },
    editor: {
      name: 'Editor',
      description: 'Content editor with full content and file management',
      permissions: {
        content: ['create', 'read', 'update', 'delete'],
        files: ['create', 'read', 'update', 'delete'],
        settings: ['read']
      }
    },
    admin: {
      name: 'Administrator',
      description: 'Full system administrator with all permissions',
      permissions: {
        content: ['create', 'read', 'update', 'delete'],
        files: ['create', 'read', 'update', 'delete'],
        users: ['create', 'read', 'update', 'delete'],
        settings: ['read', 'update']
      }
    }
  },
  defaultRole: 'user',
  adminRoles: ['admin', 'editor']
};

/**
 * The declared roles over the defaults. A declared role replaces the default
 * of the same name whole; roles not declared keep their defaults.
 */
export function resolveRoles(declared: Partial<RoleSettings> | undefined): RoleSettings {
  return {
    ...DEFAULT_ROLES,
    ...declared,
    definitions: { ...DEFAULT_ROLES.definitions, ...declared?.definitions }
  };
}

/**
 * Whether `role` grants `action` on `resource`. A user may hold several roles
 * as a comma-separated list (Better Auth's format); any of them is enough.
 * Unknown roles grant nothing.
 */
export function permits(
  roles: RoleSettings,
  role: string | null | undefined,
  action: string,
  resource: string
): boolean {
  if (!role) return false;
  return role.split(',').some((name) => {
    const granted = roles.definitions[name.trim()]?.permissions as
      Record<string, readonly string[] | undefined> | undefined;
    return granted?.[resource]?.includes(action) ?? false;
  });
}

/** Every action each resource has in any role: the statement Better Auth's access control needs. */
export function statementOf(roles: RoleSettings): Record<string, string[]> {
  const statement: Record<string, string[]> = {};
  for (const { permissions } of Object.values(roles.definitions)) {
    for (const [resource, actions] of Object.entries(permissions)) {
      statement[resource] = [...new Set([...(statement[resource] ?? []), ...(actions ?? [])])];
    }
  }
  return statement;
}
