---
layout: default
title: Redirects
parent: Core Concepts
nav_order: 7
---

# Redirects

Sailor sends old addresses on to where the content lives now, and keeps a list of the addresses visitors open that lead nowhere. Manage both under **Settings → Redirects**.

## How a request is handled

A redirect only applies where the site has no page of its own: Sailor's hook looks it up when the site answers a page request with 404. Live content always wins, and ordinary requests cost nothing extra. Client-side navigations are the exception, since SvelteKit shows their 404 in the browser: those check the redirects first, from a list kept in memory.

A 404 with no redirect is logged as a broken link, counted, with the page that linked there when the browser says. Paths bots try on every site (`/wp-login.php`, `/.env` and the like) are left out, and the list stops growing at 10,000 paths.

The request's query string is kept unless the target has its own.

Site URLs have no trailing slash. The site's top layout sets `export const trailingSlash = 'ignore'` so SvelteKit leaves a path like `/contact/` to Sailor's hook, which sends it to its redirect in one hop, or else to `/contact`. Starter sites have it; `npx sailor doctor` adds it to older ones.

## Redirects Sailor adds itself

- **When a published item's URL changes.** Changing a slug or a parent redirects the old URL to the new one, and the old URLs of the pages under it too. Changing it back removes the redirect, and an item that goes live at an address takes it back from any redirect there. This covers the admin, on-page editing, MCP and restoring a revision.
- **When another page becomes the home page.** Its old address redirects to `/`, and the previous home page goes back to its own address.
- **When importing from WordPress.** Each published post's WordPress address redirects to its new one, where they differ.

Redirects never chain: a redirect to an address that redirects on goes straight to the end, and redirects that ended at a moved address are pointed at the new one.

## An item's URL

An item's URL is its collection's `basePath` (default `/<collection>/`), the slugs of its parents, then its own slug, with the language prefix your `urlStrategy` gives. The home page is at `/`, whatever its slug. A repeatable global's items have URLs the same way when it sets a `basePath`, and get the same redirects and suggestions. The same URL is an item's `.url`, its sitemap entry and the admin's preview link, so set `basePath` to match your routes.

Your routes decide what a URL shows. If a route can show an item at more than one address, redirect to its `.url`, as the demo's `[...path]` route does:

```ts
if (page.url !== `/${params.path}`) redirect(308, page.url);
```

## Broken links

Each broken link gets a suggested target from the site's published pages: an **exact match** has the same last segment, a **strong** or **possible match** an address that reads alike. Redirect links one by one, or select several and redirect them to their suggestions. Ignore paths that aren't worth a redirect. **Refresh suggestions** works them out again after content changes.

Managing redirects takes the right to edit content. Over [MCP](connecting-claude.md), changing them takes the **Publish content** scope.
