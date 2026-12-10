---
layout: default
title: Configuration & Usage
parent: RBAC & Security
nav_order: 1
---

# Better Auth RBAC Configuration

Sailor CMS uses [Better Auth's admin plugin](https://www.better-auth.com/docs/plugins/admin) for authentication and access control, providing a secure and battle-tested foundation for user management.

## How It Works

The system integrates Better Auth's access control with Sailor's content management:

1. **Better Auth** handles authentication and sessions
2. **Roles** are Sailor's defaults below, plus any you declare under `roles` in `templates/settings.ts`
3. **Runtime** checks look up the user's role in that table; no database query per check

## Default Configuration

Sailor ships three roles. They apply until you declare your own; `templates/settings.ts` doesn't need a `roles` entry to use them.

### User Role

```typescript
user: {
  name: 'User',
  description: 'Basic authenticated user with read-only content access',
  permissions: {
    content: ['read'],      // Can read published content
    files: ['read']         // Can view files
  }
}
```

### Editor Role

```typescript
editor: {
  name: 'Editor',
  description: 'Content editor with full content and file management',
  permissions: {
    content: ['create', 'read', 'update', 'delete'],  // Full content access
    files: ['create', 'read', 'update', 'delete'],     // Full file management
    settings: ['read']                                  // View-only settings
  }
}
```

### Admin Role

```typescript
admin: {
  name: 'Administrator',
  description: 'Full system administrator with all permissions',
  permissions: {
    content: ['create', 'read', 'update', 'delete'],   // Full content access
    files: ['create', 'read', 'update', 'delete'],     // Full file management
    users: ['create', 'read', 'update', 'delete'],     // User management
    settings: ['read', 'update']                        // Settings management
  }
}
```

## Permission Checking

### Automatic Route Protection

Routes are automatically protected based on user permissions:

```typescript
// In page server files - automatic permission checking
export const load = async ({ locals }) => {
  // locals.security.hasPermission() is available everywhere
  if (!locals.security.hasPermission('read', 'content')) {
    throw error(403, 'Access denied');
  }
  // ... load content
};
```

### Manual Permission Checks

For fine-grained control, check permissions explicitly:

```typescript
// Check if user can create content
const canCreate = locals.security.hasPermission('create', 'content');

// Check if user can manage other users
const canManageUsers = locals.security.hasPermission('read', 'users');

// Check if user can modify settings
const canEditSettings = locals.security.hasPermission('update', 'settings');
```

## Customizing Roles

### Modifying Existing Roles

Declare `roles` in `src/lib/sailor/templates/settings.ts`. A role you declare replaces the default role of the same name; roles you don't declare keep their defaults.

```typescript
export const settings: Partial<CMSSettings> = {
  roles: {
    definitions: {
      // Override editor to restrict file deletion
      editor: {
        name: 'Editor',
        description: 'Content editor with limited file permissions',
        permissions: {
          content: ['create', 'read', 'update', 'delete'],
          files: ['create', 'read', 'update'], // No delete permission
          settings: ['read']
        }
      }
    }
  }
};
```

### Adding Custom Roles

Add new roles alongside the existing ones:

```typescript
export const settings: Partial<CMSSettings> = {
  roles: {
    definitions: {
      // user, editor and admin keep their defaults
      moderator: {
        name: 'Moderator',
        description: 'Content moderator with review permissions',
        permissions: {
          content: ['read', 'update'], // Can review and edit, but not create/delete
          files: ['read'], // View-only file access
          settings: ['read'] // View-only settings
        }
      }
    },
    defaultRole: 'user',
    adminRoles: ['admin', 'editor', 'moderator'] // Add to admin roles if needed
  }
};
```

### Applying Changes

Run `npx sailor db:update` to regenerate `generated/settings.ts`, then restart the server. Roles are read once at startup.

## Resource Types

The system maps Sailor's content types to Better Auth resources:

| Sailor Content               | Better Auth Resource | Description               |
| ---------------------------- | -------------------- | ------------------------- |
| Collections, Globals, Blocks | `content`            | All content management    |
| Media, Uploads               | `files`              | File and media management |
| User accounts                | `users`              | User administration       |
| CMS settings                 | `settings`           | System configuration      |

## Access Tokens

A personal access token, used by MCP clients such as Claude, acts as the user who made it. A request with a token may do what the user's role allows **and** the token's scopes allow, never more. Scopes cover `content` and `files` only, so a token can't manage users or settings whatever the role. See [Connecting Claude](../core-concepts/connecting-claude.md).

## Best Practices

### Security First

- **Start restrictive** - Grant minimum permissions first, expand as needed
- **Test thoroughly** - Always verify permission changes work as expected
- **Regular audits** - Periodically review who has what access

### Role Design

- **Clear names** - Use descriptive role names that explain their purpose
- **Logical grouping** - Group related permissions together
- **Documentation** - Document custom roles and their intended use

### Development Workflow

```typescript
// 1. Declare roles in settings.ts
// 2. Run npx sailor db:update and restart
// 3. Test in development environment
```

## Troubleshooting

### Permission Denied Errors

If users get unexpected permission denials:

1. **Check role assignment** - Verify the user has the correct role
2. **Review permissions** - Ensure the role has the needed permissions
3. **Regenerate** - Run `npx sailor db:update` and restart the server

### Common Issues

**Q: User can't access admin pages**
A: Ensure their role is in the `adminRoles` array in settings

**Q: New role or permission change not taking effect**
A: Run `npx sailor db:update` to regenerate `generated/settings.ts`, then restart the server

## Integration with Better Auth

The same role table feeds Better Auth's access control (its admin plugin's `ac` and `roles`), so Better Auth's own admin endpoints and Sailor's checks agree. Sessions are handled by Better Auth core.
