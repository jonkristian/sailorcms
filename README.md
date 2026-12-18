<p align="center"><img src="src/lib/sailor/assets/emblem-tile.svg" alt="" width="72" height="72"></p>
<h1 align="center">Sailor CMS</h1>

A **smooth Sailin'** template-driven CMS that installs into your existing SvelteKit project. Define your content structure and Sailor generates your database schema and admin interface.

> EXPERIMENTAL: Sailor CMS is primarily built for my own needs, and it can be considered early beta. It uses the experimental remote functions. Use at your own risk!

![Sailor CMS Dashboard](.github/screenshots/screenshot.png)

## Key Features

- **Install into Existing Projects** - Add Sailor to any SvelteKit project with one command
- **Template-Driven** - Define collections, blocks, and globals as templates to build your own CMS
- **Auto-Generated Schema** - Database tables and migrations created from your templates
- **Modern Admin UI** - Responsive interface built with shadcn-svelte, in English and Norwegian
- **Revision History** - Every save of a collection item kept (opt in for globals), with the changes listed and one-click restore
- **On-Page Editing** - Editors change text and images right on the site
- **AI Assistants** - Built-in MCP server lets Claude read and edit content with scoped access tokens
- **Redirects** - Moved content keeps its old URLs working, and broken links come with suggested targets
- **File Management** - Image editing with focal points, S3/cloud storage, and usage tracking
- **Full TypeScript** - Type safety with generated types

## Quick Start

**Install Sailor CMS into an existing SvelteKit project:**

> Requires SvelteKit 3 and Node.js 22.17+. Upgrading from a SvelteKit 2 project? `npx sailor core:update` migrates most of it; see [Getting Started](https://sailorcms.io/docs/getting-started).

```bash
npm install github:sailorcms/cms
npx sailor core:init
```

See the [Getting Started Guide](https://sailorcms.io/docs/getting-started) for complete setup instructions.

## How It Works

Sailor CMS uses a **template-driven approach**:

1. **Define Templates** - Create collections, blocks, and globals in `./src/lib/sailor/templates`
2. **Auto-Generate Schema** - Database schema is generated from your templates
3. **Dynamic Admin** - UI automatically adapts to your content structure
4. **Type Safety** - TypeScript integration with generated types

## Tech Stack

- **Framework**: Built with and for [SvelteKit](https://svelte.dev/)
- **Database**: [Drizzle ORM](https://orm.drizzle.team/)
- **Authentication**: [Better Auth](https://better-auth.com/)
- **UI**: [shadcn-svelte](https://shadcn-svelte.com/)
- **Editor**: [TipTap](https://tiptap.dev/)

## What's Included

### CLI Installation System

- **GitHub Install** - `npm install github:sailorcms/cms` from source
- **Core Updates** - `npx sailor core:update` keeps CMS files up-to-date
- **Database Management** - Schema generation and migration commands
- **Setup Diagnostics** - `npx sailor doctor` healthchecks consumer setup with auto-fixes

### Content Management

- **Dynamic Collections** - Create any content type (posts, pages, products)
- **Flexible Blocks** - Reusable content components with drag & drop
- **Rich Text Editor** - TipTap-powered WYSIWYG with syntax highlighting
- **Revision History** - On for collections by default (last 50 saves), opt in for globals; see what each save changed and restore in one click
- **File Management** - Upload, organize, crop, rotate and set focal points, with S3 support; see where each file is used
- **Home Page Switch** - Editors pick which item is served at `/`, right from the editor
- **Dashboard** - Your drafts, recent changes by everyone, and images missing alt text
- **Relations & Tags** - Connect content with tagging and relations

### Outbound Mail

- **Driver-Pluggable** - SMTP and Gmail API (OAuth), picked at `/sailor/settings/mail`. Future drivers self-register via the `MailDriver` interface
- **Audit + Retry** - Every send recorded to `mail_events`, inspectable in-place with rendered HTML preview and syntax-highlighted source; failed sends retriable from the same view

### Developer Experience

- **TypeScript First** - Full type safety with auto-generated types
- **Template System** - Define content structure in TypeScript
- **Utility Functions** - Load collections, globals, and files with complete objects
- **Image Processing** - Transform, resize, and optimize images with caching
- **Translated Admin** - English and Norwegian, picked per user, with per-user date formats
- **Content Translation** - Localized collections and globals, hreflang, sitemap and language switcher helpers

## Documentation

**[Complete Documentation](https://sailorcms.io/docs)** - Full guides and API reference

Key sections:

- **[Getting Started](https://sailorcms.io/docs/getting-started)** - Setup and first steps
- **[Deployment](https://sailorcms.io/docs/deployment-guide)** - Production deployment with Coolify
- **[Templates](https://sailorcms.io/docs/core-concepts/templates)** - Creating collections, blocks, and globals
- **[Field Types](https://sailorcms.io/docs/core-concepts/field-types)** - Complete field reference
- **[Content Translation](https://sailorcms.io/docs/core-concepts/content-translation)** - Localized content and routing
- **[On-Page Editing](https://sailorcms.io/docs/core-concepts/on-page-editing)** - Editing on the site itself
- **[Connecting Claude](https://sailorcms.io/docs/core-concepts/connecting-claude)** - MCP server and access tokens
- **[Redirects](https://sailorcms.io/docs/core-concepts/redirects)** - Redirects and broken links
- **[Environment Variables](https://sailorcms.io/docs/environment-variables)** - Declaring env vars in `src/env.ts`
- **[Utilities](https://sailorcms.io/docs/reference/utilities)** - Frontend helpers and API reference
- **[ACL](https://sailorcms.io/docs/rbac/acl)** - User roles and permissions

## Commands

### CLI Commands (Run from your project directory)

```bash
# Installation & Updates
npm install github:sailorcms/cms  # Install from GitHub
npx sailor core:init                      # Initialize CMS in your project
npx sailor core:update                    # Update core CMS files

# Database Management
npx sailor db:update             # Update database schema from template changes
npx sailor db:generate           # Regenerate generated/schema.ts + types.ts (no migration)
npx sailor db:seed               # Seed roles, blocks, collections, globals from templates
npx sailor db:backup             # Backup database to S3/local
npx sailor db:restore            # Restore database from backup
npx sailor db:repair             # Apply missing columns to a drifted DB (--dry-run supported)
npx sailor db:repair-timestamps  # Fix ms-leaked timestamps to seconds (--dry-run supported)
npx sailor db:repair-accounts    # Repair auth account rows (--dry-run supported)

# Content
npx sailor content:purge-locale <code>  # Delete a removed locale's translations

# Search
npx sailor search:reindex  # Rebuild the search_index table

# User Management
npx sailor users:list    # List all users
npx sailor users:role    # Change user role
npx sailor users:verify  # Verify user account

# Diagnostics
npx sailor doctor        # Healthcheck consumer setup (run if upgrade or build acts up)
npx sailor doctor --fix  # Auto-fix any fixable issues
```

## Deployment

Sailor CMS works with any SvelteKit-compatible platform. See the **[Deployment Guide](https://sailorcms.io/docs/deployment-guide)** for detailed instructions on:

- **Coolify** - Step-by-step containerized deployment
- **SQLite with persistent storage** - Database configuration
- **Automated backups** - S3/R2 backup setup

## Community

- [Join Discord](https://discord.gg/7nfRqRyTZx) - Get help, share ideas, and connect with other users
- [Report bugs](https://github.com/sailorcms/cms/issues) - Found an issue? Let us know!

## Contributing

We welcome contributions! Please see our [Contributing Guide](https://sailorcms.io/docs/contributing) for details on:

- Setting up the development environment
- Code style and conventions
- Submitting pull requests
- Reporting issues

## Disclaimer

Sailor CMS may contain bugs that could result in data loss. We are not responsible for any data loss or corruption. Always backup your data and use at your own risk.
