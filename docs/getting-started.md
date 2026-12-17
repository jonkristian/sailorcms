---
layout: default
title: Getting Started
nav_order: 2
---

# Getting Started

Get Sailor running in your SvelteKit project in minutes.

## Installation

If you don't have a SvelteKit project yet, scaffold one first:

```bash
npx sv create your-app --template minimal --types ts --add sveltekit-adapter="adapter:node"
cd your-app
```

Leave out the `tailwindcss`, `drizzle` and `better-auth` add-ons; Sailor sets those up itself. `core:init` removes the welcome page and root layout that `sv create` adds, since your site's routes live in `src/routes/(site)/`. If you've already edited them, it leaves them in place and asks you to move them.

Then install Sailor:

```bash
npm install github:jonkristian/sailorcms
npx sailor core:init # Initializes the cms by copying required files into your project.
npx sailor db:update # Regenerate files from your templates & updates your database.
```

Sailor requires SvelteKit 3. `core:init` adds the `sailor()` plugin from `sailorcms/vite` to your `vite.config.ts` (aliases, SSR and dependency-optimizer settings, and the admin's i18n compiler), adds `paths` for `$sailor` and `sailorcms/*` to `tsconfig.json`, and patches the `sveltekit({...})` options (adds `experimental.remoteFunctions`, ensures `compilerOptions.runes: true` and `compilerOptions.experimental.async: true`, and wires up `vitePreprocess({ script: true })`). If anything was skipped because your config didn't match the expected shape, run `npx sailor doctor --fix` to apply the missing pieces.

Upgrading an existing SvelteKit 2 project: `core:update` moves `svelte.config.js` into `sveltekit({...})` (the old file is kept as `svelte.config.js.bak`), points `tsconfig.json` at `$app/tsconfig`, and rewrites hook type imports, `$app/environment` and `$env/*` in your own code. What it can't rewrite safely (`$app/stores`, `$lib`, env vars your code reads but `src/env.ts` doesn't declare) is listed at the end of the run; `npx sailor doctor` reports the same list.

> **⚠️ Important**: If you have already installed Lucia, Drizzle, or Tailwind , you might have to do some manual setup. Sailor provides its own authentication, database layer, and styling. If you do install these packages, additional manual configuration will be required to avoid conflicts.

The installer will:

- Add required dependencies
- Copy CMS core files
- Set up admin routes at `/sailor`
- Generate database schema
- Give you starter templates for collections, blocks and globals.

## Environment Setup

`core:init` creates a `.env` for you (when one didn't already exist) from the annotated `.env.sailor` reference, with a freshly generated `BETTER_AUTH_SECRET` and `DATABASE_URL=file:./sailor.sqlite`. Fill in the extras you need (Turso/Postgres URL, S3 storage, SMTP, OAuth) right there.

If you already had a `.env`, the installer leaves it alone. In that case make sure it has at minimum:

```bash
BETTER_AUTH_SECRET=your-32-character-secret-key # generate with: openssl rand -base64 32
DATABASE_URL=file:./sailor.sqlite
```

See [Environment Variables](environment-variables.md) for complete configuration details.

## Start Development

```bash
npm run dev
```

Visit http://localhost:5173/sailor to access the admin interface.

## User Role

When you've registered your account you would most likely want to give that account `admin` privileges. You can do this by running `npx sailor users:role your-email@domain.com admin`

## Ready to Use Templates

Sailor comes with pre-built templates including Posts, Pages, FAQ, Menus, and various block types. These are ready to use immediately - no coding required!

Learn more about templates and how to customize them in the **[Templates Guide](core-concepts/templates.md)**.

## Using Content in Your Frontend

Once you have content in your CMS, you'll want to display it on your website. Sailor provides simple utility functions to load your content.

See **[Utilities Guide](reference/utilities.md)** for complete examples and API reference.

## Essential Commands

```bash
# Update database schema after template changes
npx sailor db:update

# Backup and restore database
npx sailor db:backup # Backup to S3/R2
npx sailor db:backup --output ./backups/ # Local backup
npx sailor db:restore backup-file.sqlite.gz --force # Restore from file

# Repair drifted DB (missing columns from generated/schema.ts)
npx sailor db:repair --dry-run # Preview ALTERs without applying
npx sailor db:repair # Apply missing columns
npx sailor db:repair --all # Also run the data repairs below, in dependency order

# Repair timestamp columns containing millisecond values (0.4.0 ms-leak)
npx sailor db:repair-timestamps --dry-run

# Backfill accounts.issuer after upgrading to better-auth 1.7 (run after db:update)
npx sailor db:repair-accounts --dry-run
npx sailor db:repair-accounts

# Manage users and roles
npx sailor users:list # List users
npx sailor users:role user@example.com admin # Change user role
npx sailor users:verify user@example.com # Verify a user

# Diagnose common setup issues (run if upgrade or build behaves oddly)
npx sailor doctor # Read-only healthcheck
npx sailor doctor --fix # Auto-fix what's fixable
```

> **Note**: Use `npx sailor` for all CLI commands.

## Deployment

Ready to deploy your Sailor CMS to production? See the complete **[Deployment Guide](deployment-guide/deployment.md)** for step-by-step instructions for Coolify deployment, including:

- SQLite with persistent storage
- Environment variable configuration
- Automated backup setup
- Troubleshooting tips

## Next Steps

- **[Deployment Guide](deployment-guide/deployment.md)** - Deploy to production with Coolify
- **[Templates Guide](core-concepts/templates.md)** - Learn about collections, blocks, and globals
- **[Field Types](core-concepts/field-types.md)** - Complete field reference
- **[Utilities](reference/utilities.md)** - Frontend helper functions

## Troubleshooting

**First stop:** `npx sailor doctor` runs a read-only healthcheck across config, deps, schema, and routes. `npx sailor doctor --fix` auto-applies anything fixable. Run it before digging into the specific cases below.

**CMS admin not loading?**

- Ensure `BETTER_AUTH_SECRET` is set in `.env`
- Run `npx sailor db:update` to ensure latest database schema

**Database errors?**

- Verify `DATABASE_URL` format is correct
- For Turso, ensure `DATABASE_AUTH_TOKEN` is set
- Check network connectivity to database

**`db:update` reports "Schema drift detected"?**

This happens when migration tracking thinks migrations are applied but the DB schema doesn't match. Most commonly seen after upgrading from pre-0.4.0 push-mode syncing. Run `npx sailor db:repair --dry-run` to see which columns are missing, then `npx sailor db:repair` to apply them. Future `db:update` runs will then succeed normally.

**Fields you defined in templates aren't showing in the database?**

- First check: `npx sailor db:repair --dry-run` will list any missing columns
- If drift is detected, run `npx sailor db:repair` to apply the missing columns to the live DB
- Verify the field key in your template doesn't conflict with a core field (e.g. `id`, `slug`, `created_at`)

**Authentication issues?**

- Ensure `BETTER_AUTH_SECRET` is at least 32 characters
- Regenerate secret with `openssl rand -base64 32`
- Clear browser cookies and try again

**Template changes not showing?**

- Run `npx sailor db:update` after making changes
- Restart your development server
- Check template syntax for typos
- Ensure all required fields are defined
- Verify field types are valid
