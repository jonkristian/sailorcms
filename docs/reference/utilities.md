---
layout: default
title: Utilities
parent: API Reference
nav_order: 1
---

# Utilities

Simple helper functions for loading content in your SvelteKit app.

## Collections

The `getCollections()` function is your one-stop solution for all collection queries. It intelligently returns either a single item or multiple items based on the options you provide.

```typescript
import { getCollections } from 'sailorcms/utils/index';
import type { Post, Page } from '$sailor/generated/types';

// Multiple items - returns { items, total, hasMore, pagination?, grouped? }
const posts = await getCollections<Post>('posts');

// Single item by slug - returns Item | null
const post = await getCollections<Post>('posts', {
  itemSlug: 'my-post'
});

// Single item by ID - returns Item | null
const post = await getCollections<Post>('posts', {
  itemId: 'some-uuid'
});

// Get children of a parent
const subpages = await getCollections<Page>('pages', {
  parentId: 'parent-page-id'
});

// Get siblings of an item
const relatedPosts = await getCollections<Post>('posts', {
  siblingOf: 'current-post-id',
  excludeCurrent: true
});

// Items automatically include hierarchical URL property
const pages = await getCollections<Page>('pages');
pages.items.forEach((page) => {
  console.log(page.url); // "/parent-page/child-page" (hierarchical)
  console.log(page.title); // "Child Page Title"
  console.log(page.slug); // "child-page"
});

// Optional: include breadcrumb navigation
const pagesWithBreadcrumbs = await getCollections<Page>('pages', {
  includeBreadcrumbs: true
});
pagesWithBreadcrumbs.items.forEach((page) => {
  console.log(page.url); // "/parent-page/child-page"
  console.log(page.breadcrumbs); // [{ title: "Parent Page", url: "/parent-page", slug: "parent-page" }]
});

// Pagination support
const paginatedPosts = await getCollections<Post>('posts', {
  limit: 10,
  currentPage: 2,
  baseUrl: '/blog'
});
console.log(paginatedPosts.items); // Array of posts
console.log(paginatedPosts.total); // Total count
console.log(paginatedPosts.hasMore); // Has more pages?
console.log(paginatedPosts.pagination); // Full pagination info

// Filter by status
const drafts = await getCollections<Post>('posts', {
  status: 'draft' // 'published', 'draft', or 'all'
});

// Filter by related content
const techPosts = await getCollections<Post>('posts', {
  whereRelated: {
    field: 'categories',
    value: 'technology'
  }
});

// Localized collections — fetch a specific translation, fall back to
// the default locale if the requested one has no row yet. Ignored on
// non-localized collections. See Content Translation guide.
const post = await getCollections<Post>('posts', {
  itemSlug: 'hello',
  locale: 'nb-NO',
  fallback: 'default' // 'default' | 'strict'
});

// Complex queries with filtering, ordering, grouping
const posts = await getCollections<Post>('posts', {
  limit: 10,
  currentPage: 2,
  baseUrl: '/blog',
  status: 'published',
  includeBlocks: false,
  groupBy: 'tags',
  orderBy: 'created_at',
  order: 'desc',
  whereRelated: { field: 'categories', value: 'tech' }
});
```

### Collection Options

| Option                | Type                              | Description                                                                                                                                                                                                                                              |
| --------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `itemSlug`            | `string`                          | Get specific item by slug (returns single item)                                                                                                                                                                                                          |
| `itemId`              | `string`                          | Get specific item by ID (returns single item)                                                                                                                                                                                                            |
| `parentId`            | `string`                          | Get children of this parent                                                                                                                                                                                                                              |
| `siblingOf`           | `string`                          | Get siblings of this item                                                                                                                                                                                                                                |
| `excludeCurrent`      | `boolean`                         | Exclude current item from siblings query (default: `true`)                                                                                                                                                                                               |
| `status`              | `'published' \| 'draft' \| 'all'` | Filter by status (default: `'published'`)                                                                                                                                                                                                                |
| `includeBlocks`       | `boolean \| 'grouped'`            | Load blocks for items (default: `true`). `true` gives a flat list; `'grouped'` gives the tree with block groups as nodes, which a page built with groups needs. In development a warning says when `true` meets grouped blocks.                          |
| `includeBreadcrumbs`  | `boolean`                         | Generate breadcrumb navigation (default: `false`)                                                                                                                                                                                                        |
| `includeAuthors`      | `boolean`                         | Populate author details (default: `false`)                                                                                                                                                                                                               |
| `loadFullFileObjects` | `boolean`                         | File fields, the item's and its blocks', as file objects with url, alt and title instead of IDs (default: `false`)                                                                                                                                       |
| `orderBy`             | `string`                          | Field to order by (default: `'created_at'`)                                                                                                                                                                                                              |
| `order`               | `'asc' \| 'desc'`                 | Sort order (default: `'desc'`)                                                                                                                                                                                                                           |
| `groupBy`             | `string`                          | Group results by field                                                                                                                                                                                                                                   |
| `limit`               | `number`                          | Limit number of results                                                                                                                                                                                                                                  |
| `offset`              | `number`                          | Offset for pagination                                                                                                                                                                                                                                    |
| `baseUrl`             | `string`                          | Base URL for pagination links                                                                                                                                                                                                                            |
| `currentPage`         | `number`                          | Current page for pagination                                                                                                                                                                                                                              |
| `whereRelated`        | `object`                          | Filter by related content: `{ field, value, recursive? }`                                                                                                                                                                                                |
| `user`                | `User \| null`                    | User context for ACL filtering                                                                                                                                                                                                                           |
| `locale`              | `string`                          | BCP-47 locale (e.g. `'en'`, `'nb-NO'`) for localized collections. Defaults to `content.i18n.default`. Ignored for non-localized.                                                                                                                         |
| `fallback`            | `'default' \| 'strict'`           | Behavior when the requested locale has no row: `'default'` returns the default-locale row stamped `isFallback: true` + `requestedLocale` (the asked-for code); `'strict'` returns `null` / omits. Defaults to `content.i18n.fallback`, then `'default'`. |

### Return Types

**Single Item Query** (when `itemSlug` or `itemId` is provided):

```typescript
type CollectionsSingleResult<T> =
  | (T & {
      url: string;
      breadcrumbs?: BreadcrumbItem[];
      blocks?: BlockWithRelations[];
    })
  | null;
```

**Multiple Items Query** (default):

```typescript
type CollectionsMultipleResult<T> = {
  items: (T & {
    url: string;
    breadcrumbs?: BreadcrumbItem[];
    blocks?: BlockWithRelations[];
  })[];
  total: number;
  hasMore: boolean;
  pagination?: Pagination;
  grouped?: Record<string, T[]>;
};
```

## Globals

The `getGlobals()` function handles all global queries with the same intelligent single/multiple return pattern.

What comes back depends on the global and the options:

| Global and options                      | Returns                                              |
| --------------------------------------- | ---------------------------------------------------- |
| Repeatable, no `itemSlug` / `itemId`    | `{ items, total, hasMore }`, always, even when empty |
| Repeatable, with `itemSlug` or `itemId` | The item, or `null`                                  |
| Flat (`dataType: 'flat'`)               | Its one item, or `null`; no options needed           |

### Types come from the slug

Called with the slug of a collection or global your templates define, `getCollections` and `getGlobals` return its generated type, with no type argument or cast:

```typescript
const page = await getCollections('pages', { itemSlug: 'about' }); // Page & { url, blocks, … } | null
const details = await getGlobals('details'); // DetailGlobal | null (a flat global)
const faq = await getGlobals('faq'); // { items: FaqGlobal[], … }

for (const block of page?.blocks ?? []) {
  if (block.blockType === 'hero') block.subtitle; // narrowed to HeroBlock
}
```

With `includeBlocks: 'grouped'`, blocks are `TypedBlockOrGroup`: tell groups apart with `isBlockGroup(node)`. A file field is `FileValue`: its id, or the file object with `loadFullFileObjects`. A slug only known at runtime, or an explicit type argument (`getCollections<Post>(…)`), gives the looser types as before.

```typescript
import { getGlobals } from 'sailorcms/utils/index';
import type { Menu, Category } from '$sailor/generated/types';

// Multiple items from repeatable globals
const menus = await getGlobals<Menu>('menus');
console.log(menus.items); // Array of menu items
console.log(menus.total); // Total count

// Single item by slug
const mainMenu = await getGlobals<Menu>('menus', {
  itemSlug: 'main'
});

// Single item by ID
const menuById = await getGlobals<Menu>('menus', {
  itemId: 'some-uuid'
});

// Filter by parent (for nested/hierarchical globals)
const topCategories = await getGlobals<Category>('categories', {
  parentId: null // or specific parent ID
});

// Get siblings of an item
const relatedCategories = await getGlobals<Category>('categories', {
  siblingOf: 'current-category-id'
});

// Complex queries with grouping, tags, ordering
const faqsByTags = await getGlobals('faq', {
  withTags: true,
  groupBy: 'tags',
  orderBy: 'title',
  order: 'asc',
  limit: 50
});

// Filter by related content. Walks the junction owned by the named
// many-to-many field, so it needs a `many-to-many` relation on the global —
// and a repeatable global to filter. Throws if either is missing.
const techCategories = await getGlobals<Category>('categories', {
  whereRelated: { field: 'topics', value: 'technology', recursive: true }
});

// Localized repeatable globals — same locale / fallback options as
// collections. Ignored for flat globals and non-localized templates.
const faq = await getGlobals('faq', { locale: 'nb-NO', fallback: 'default' });
```

### Global Options

| Option                | Type                              | Description                                                                                                                                                                                                                                            |
| --------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `itemSlug`            | `string`                          | Get specific item by slug (returns single item)                                                                                                                                                                                                        |
| `itemId`              | `string`                          | Get specific item by ID (returns single item)                                                                                                                                                                                                          |
| `parentId`            | `string`                          | Get children of this parent                                                                                                                                                                                                                            |
| `siblingOf`           | `string`                          | Get siblings of this item                                                                                                                                                                                                                              |
| `excludeCurrent`      | `boolean`                         | Exclude current item from siblings query (default: `true`)                                                                                                                                                                                             |
| `withRelations`       | `boolean`                         | Include relations for items (default: `true`)                                                                                                                                                                                                          |
| `withTags`            | `boolean`                         | Include tags for items (default: `false`)                                                                                                                                                                                                              |
| `loadFullFileObjects` | `boolean`                         | Load full file objects vs just IDs (default: `false`)                                                                                                                                                                                                  |
| `groupBy`             | `string`                          | Group results by field                                                                                                                                                                                                                                 |
| `orderBy`             | `string`                          | Field to order by (default: `'sort'`)                                                                                                                                                                                                                  |
| `order`               | `'asc' \| 'desc'`                 | Sort order (default: `'asc'`)                                                                                                                                                                                                                          |
| `limit`               | `number`                          | Limit number of results                                                                                                                                                                                                                                |
| `offset`              | `number`                          | Offset for pagination                                                                                                                                                                                                                                  |
| `status`              | `'published' \| 'draft' \| 'all'` | Filter repeatable globals by status (default: `'published'`, so drafts never reach the site). Flat globals have no status and ignore it.                                                                                                               |
| `whereRelated`        | `object`                          | Filter by related content: `{ field, value, recursive? }`. Repeatable globals with a `many-to-many` field only.                                                                                                                                        |
| `user`                | `User \| null`                    | User context for ACL filtering                                                                                                                                                                                                                         |
| `locale`              | `string`                          | BCP-47 locale for localized repeatable globals. Defaults to `content.i18n.default`. Ignored for flat globals and non-localized templates.                                                                                                              |
| `fallback`            | `'default' \| 'strict'`           | Behavior when the requested locale has no row: `'default'` returns the default-locale row stamped `isFallback: true` + `requestedLocale` (the asked-for code); `'strict'` omits / returns null. Defaults to `content.i18n.fallback`, then `'default'`. |

### Return Types

**Single Item Query** (when `itemSlug` or `itemId` is provided):

```typescript
type GlobalsSingleResult<T> = T | null;
```

**Multiple Items Query** (default):

```typescript
type GlobalsMultipleResult<T> = {
  items: T[];
  total: number;
  hasMore?: boolean;
  grouped?: Record<string, T[]>;
};
```

## Search

The `search()` function queries a denormalized `search_index` table that's populated automatically on content save (via `SearchIndexService` hooks). Matching items are re-fetched through `getCollections`/`getGlobals`, so results carry `.url`, blocks, and ACL just like the other utilities.

On SQLite/Turso, search uses FTS5 with the trigram tokenizer (substring-friendly: "sail" finds "sailor", "mail" finds "email"). If FTS5 isn't available or returns zero matches, it falls back to a case-insensitive LIKE on title + indexed text.

```typescript
import { search } from 'sailorcms/utils/index';

// Search everything marked searchable (no scope)
const results = await search('sailing', { user: locals.user });

// Narrow to specific entities
const results = await search('sailing', {
  scope: {
    collections: ['posts', 'pages'],
    globals: ['faq']
  },
  limit: 20,
  user: locals.user
});

results.items.forEach((r) => {
  console.log(r.entityType); // 'collection' | 'global'
  console.log(r.entityName); // 'posts', 'faq', etc.
  console.log(r.item.title); // the hydrated row
  console.log(r.snippet); // excerpt built from the hydrated entity's content
  console.log(r.matchedFields); // ['title', 'content']
});
```

### Enabling search on a template

```typescript
// src/lib/sailor/templates/collections/posts.ts
export const postsCollection: CollectionDefinition = {
  // ...
  options: {
    searchable: true
  }
};
```

The indexer walks all top-level `string` / `text` / `textarea` / `wysiwyg` / `email` / `link` fields, plus block content for collections with `options.blocks: true`, plus any tags attached to the item. Arrays/objects/relations beyond blocks aren't walked in v1.

### Search Options

| Option        | Type                              | Description                                                            |
| ------------- | --------------------------------- | ---------------------------------------------------------------------- |
| `scope`       | `{ collections?, globals? }`      | Narrow the set of entities to search (default: all marked searchable)  |
| `limit`       | `number`                          | Max results per page (default: `20`)                                   |
| `offset`      | `number`                          | Offset for pagination (default: `0`)                                   |
| `status`      | `'published' \| 'draft' \| 'all'` | Status filter for collections only (globals ignore status)             |
| `user`        | `User \| null`                    | User context for ACL filtering                                         |
| `baseUrl`     | `string`                          | Include a `pagination` object in the result (same as `getCollections`) |
| `currentPage` | `number`                          | Current page for pagination metadata                                   |

### Return Type

```typescript
type SearchResult = {
  items: Array<{
    entityType: 'collection' | 'global';
    entityName: string;
    item: any; // Hydrated via getCollections/getGlobals
    matchedFields: string[];
    snippet?: string;
  }>;
  total: number;
  totalByEntity: Record<string, number>; // e.g. { posts: 5, pages: 2, faq: 1 }
  hasMore: boolean;
  pagination?: Pagination; // Populated when both `limit` and `baseUrl` are provided
};
```

Results are sorted by `updated_at` descending across all entities. For an empty query, `search()` returns `{ items: [], total: 0, totalByEntity: {}, hasMore: false }`.

### Pagination example

```typescript
// +page.server.ts
import { search } from 'sailorcms/utils/index';

export async function load({ url, locals }) {
  const query = url.searchParams.get('q')?.trim() ?? '';
  const page = Math.max(1, Number(url.searchParams.get('page') ?? '1') || 1);
  const limit = 10;

  const results = query
    ? await search(query, {
        limit,
        offset: (page - 1) * limit,
        currentPage: page,
        baseUrl: '/search',
        user: locals.user ?? null
      })
    : null;

  return { query, results };
}
```

### Full rebuild

If the index drifts (e.g. after bulk imports, tag-key migrations, or dropping FTS manually), rebuild it:

```bash
npx sailor search:reindex
```

This clears `search_index` + `search_index_fts` and repopulates from every searchable entity's live rows. It runs the same indexer as the admin's rebuild (Settings → Search), so blocks, arrays, relations and every translation are included. The CLI loads it through Vite, so it needs a development install; on a production server, use the admin button.

## Files & Images

### Client-side (Browser Components)

```typescript
import { getFile, getImage } from 'sailorcms/utils/files/index';

// Get any file URL (works with UUIDs or file paths)
const fileUrl = getFile('file-id-123');
const docUrl = getFile('/uploads/document.pdf');

// One size: with `width` and no `widths`, `src` is that size
const { src } = getImage('file-id-123', {
  width: 800,
  height: 600,
  quality: 90,
  format: 'webp'
});

// Responsive images with srcset
const responsive = getImage('file-id-123', {
  responsive: true,
  widths: [400, 800, 1200],
  aspectRatio: 16 / 9,
  quality: 90
});
// Returns: { src: string, srcset: string, sizes: string }

// CMS provides default breakpoints: [375, 768, 1200, 1600]
// Override if needed for your project:
import { setDefaultBreakpoints } from 'sailorcms/utils/files/index';
setDefaultBreakpoints([375, 768, 1024, 1400]);

// getImage() is responsive by default (modern web best practice)
const responsive = getImage('file-id-123', { aspectRatio: 4 / 3 });
// Returns: { src: string, srcset: string, sizes: string }

// Generate complete HTML with fallback support
const html = getImage('file-id-123', {
  html: true,
  alt: 'Product image',
  fallback: '/images/placeholder.jpg',
  class: 'product-image',
  aspectRatio: 4 / 3
});
// Returns: '<img src="..." srcset="..." sizes="..." alt="Product image" class="product-image">'
```

### Server-side (Page Load Functions)

```typescript
import { getFile, getImage, getImagesByTags } from 'sailorcms/utils/files/server';

// Get file URL by database ID (for SEO meta tags, etc.)
const fileUrl = await getFile('file-id-123');

// Get image with transformations (for og:image, etc.)
const ogImage = await getImage('file-id-123', {
  width: 1200,
  height: 630,
  quality: 90
});

// Get images by tags with pagination
const galleryImages = await getImagesByTags(['gallery', 'featured']);
// Returns: { images: ImageWithTags[], total: number, hasMore: boolean }

// Get images with pagination options
const result = await getImagesByTags(['nature'], {
  limit: 20,
  offset: 0,
  matchAll: false // false = match ANY tag, true = match ALL tags
});

// Get images that have ALL specified tags
const specificImages = await getImagesByTags(['nature', 'sunset'], {
  matchAll: true,
  limit: 10,
  offset: 20
});
```

## Content Utilities

```typescript
import { renderContent, getExcerpt } from 'sailorcms/utils/content/index';

// Convert TipTap JSON content to HTML
const html = renderContent(post.content);
const html = renderContent(page.content);

// Get excerpt from content with custom length
const excerpt = getExcerpt(post.content, 160); // 160 characters
const excerpt = getExcerpt(page.content, 300); // 300 characters

// Custom suffix
const excerpt = getExcerpt(post.content, 160, ' [read more]');
```

**Content Utilities Features:**

- **`renderContent()`** - Handles both TipTap JSON and HTML strings, automatically converts TipTap to HTML
- **`getExcerpt()`** - Extracts clean text excerpts, respects word boundaries, supports custom length and suffix
- **Smart content detection** - Automatically detects content type and processes accordingly
- **HTML stripping** - Removes HTML tags when extracting plain text for excerpts

## Settings

```typescript
import { getSiteSettings } from 'sailorcms/utils/index';

// Site-specific settings (contact email, social media, etc.)
const config = await getSiteSettings();
```

## Email

Sailor's outbound mail is driver-pluggable. The active driver is chosen in `/sailor/settings/mail` (SMTP or Gmail API); consumer code calls `sendMail()` without caring which driver is active.

```typescript
import { sendMail, isMailConfigured } from 'sailorcms/utils/mail/server';
import { emailLayout, emailButton } from 'sailorcms/utils/mail/templates/layout';

const result = await sendMail({
  to: 'someone@example.com',
  subject: 'New contact form submission',
  text: 'Plain-text body',
  html: emailLayout({
    body: `<h1>New submission</h1><p>HTML body</p>${emailButton('Open in dashboard', 'https://…')}`
  }),
  replyTo: 'visitor@example.com'
});

if (!result.ok) {
  console.error(result.error); // real backend error from the active driver
}

if (!(await isMailConfigured())) {
  // Fall back, queue for later, etc.
}
```

`sendMail()` returns `Promise<SendResult>` — `{ ok: true, messageId?: string }` on success or `{ ok: false, error: string }` otherwise (missing config, refused by remote, etc.). On success the `messageId` carries the provider's identifier (nodemailer envelope ID for SMTP, Gmail API `response.id` for Gmail) — useful for cross-referencing with the SMTP server's logs or the Gmail API. Drivers parse their backend's actual error message (e.g. Google's `error.message` JSON field) so the error string is meaningful — surface it directly in admin UI toasts.

**Mail outbox.** Every `sendMail()` call is recorded to the `mail_events` table — recipient, subject, body, driver, status, error (if any), provider message-id, attempt count. Admins inspect the recent activity panel at `/sailor/settings/mail` (rendered HTML preview, syntax-highlighted source, copy-to-clipboard message-id) and can retry failed sends in place — retries update the same row (status flips, `attempts` increments) so the failed-count badge reflects current state rather than carrying forever-stale rows.

**Drivers:**

- `smtp` — uses `SMTP_*` env vars (see [Environment Variables](../environment-variables.md)).
- `gmail` — uses an OAuth-linked Google account with the `gmail.send` scope. Connect it with **Connect Google** in `/sailor/settings/mail` (or `/sailor/account`), then pick the active sender there.

**Templates:** `sailorcms/utils/mail/templates/` ships a generic HTML email layout (Inter font, dark-mode-aware) with helpers — `emailLayout`, `emailButton`, `infoBox`, `infoRow`, `sectionHeading` — plus ready-made templates returning `{ subject, html, text }`:

```typescript
import { passwordResetTemplate } from 'sailorcms/utils/mail/templates/auth';
import { testEmailTemplate } from 'sailorcms/utils/mail/templates/system';

await sendMail({ to: user.email, ...passwordResetTemplate({ url }) });
await sendMail({ to: admin.email, ...testEmailTemplate() });
```

Sailor's own password-reset, email-verification and admin test-email flows use these helpers. Setting `EMAIL_VERIFICATION=true` gates new signups behind a verification email.

## SEO

Sailor ships three helpers in `sailorcms/utils/content/seo`:

- **`extractSEO(item, options)`** — pulls SEO fields off an item with sensible fallbacks (`meta_title` → `title`, `meta_description` → `excerpt`, OG image walks `og_image` → `featured_image` → `image`). Auto-derives `published_time` / `modified_time` / `tags` for articles. On localized sites, pass `currentUrl` (absolute URL of the current request) for a self-canonical fallback and `translations` (the same array fed to `<HreflangLinks>`) to populate `og:locale:alternate` per sibling locale. **Author bylines are opt-in only** — pass `authorName` explicitly via options if you want it surfaced; sailor never reads the item's `author` column for this (that column tracks who last edited the row, which a migration or admin fix can desync from who actually wrote it).
- **`generateMetaTags(seo)`** — renders `<title>`, `<meta name="description">`, `<link rel="canonical">`, full Open Graph block (`og:type`, `og:title`, `og:description`, `og:image`, `og:url`, `og:site_name`, `og:locale`, `og:locale:alternate`), Twitter Card tags, `<meta name="author">`, and `article:*` properties when `ogType === 'article'`.
- **`generateJsonLd(item, options)`** — emits `<script type="application/ld+json">` blocks: `BlogPosting` when `type: 'article'`, plus `BreadcrumbList` when `item.breadcrumbs` is populated. Absolute URLs need `siteUrl`; without it, image / mainEntityOfPage / breadcrumb URLs are skipped (Google rejects relative URLs).

```typescript
import { getCollections, getSiteSettings } from 'sailorcms/utils/index';
import { extractSEO, generateMetaTags, generateJsonLd } from 'sailorcms/utils/content/seo';

// Get post with SEO fields (automatically included with seo: true)
const post = await getCollections('posts', {
  itemSlug: 'my-post',
  includeBreadcrumbs: true, // optional — enables BreadcrumbList JSON-LD
  includeAuthors: true // optional — populates post.author with { id, name, email }
});
const siteConfig = await getSiteSettings();

// Author byline is opt-in. For a small personal blog where author === editor
// this is fine; on a multi-author site you'd want a dedicated `byline` field
// on the template so it's stable across edits and not tied to user accounts.
const authorName = post.author && typeof post.author === 'object' ? post.author.name : undefined;

const seo = await extractSEO(post, {
  siteName: siteConfig.siteName,
  siteLang: siteConfig.siteLang, // BCP-47 tag — emitted as og:locale (xx_YY)
  ogType: 'article', // → article:* meta tags + BlogPosting JSON-LD
  authorName
});

const metaTags = generateMetaTags(seo);
const jsonLd = await generateJsonLd(post, {
  type: 'article',
  siteName: siteConfig.siteName,
  siteUrl: siteConfig.siteUrl,
  authorName
});

// In +page.svelte:
// <svelte:head>
//   {@html data.metaTags}
//   {@html data.jsonLd}
// </svelte:head>
```

### What gets `ogType: 'article'`

Use `'article'` for editorial / blog / news content. Skip it (defaults to `'website'`) for marketing pages, landing pages, product pages, etc. Stamping `BlogPosting` on non-article content gets flagged in Search Console as "structured data with unusable type" — it's not a penalty, but it's noise. Product pages need `Product` schema (write manually); homepages typically need `WebSite` / `Organization` in the root layout (separate from per-page SEO).

### Site language

`getSiteSettings().siteLang` returns the BCP-47 tag set on `/sailor/settings` (e.g. `en`, `nb-NO`). Independent of the admin UI locale, so "Norwegian site, English admin" is a valid setup. Pass it to `extractSEO` for `og:locale`. For `<html lang>` on the public site, set it directly in your `app.html` (`<html lang="nb-NO">`) — for the common case where the site language doesn't vary per route, that's simpler than threading a transform through the hook.

### Canonical URLs

The item-level `canonical_url` field is **opt-in only** — no auto-generation. Leave it blank for the common case (one page, one URL) and search engines figure it out. Fill it explicitly for cross-domain syndication, URL aliases, or content syndicated from another source.

For localized sites, pass `currentUrl` to `extractSEO` so each translation gets a self-canonical that matches its own URL — otherwise every locale shares whatever (if anything) was filled on the row, and Google can collapse the duplicates onto a single representative. `extractSEO`'s `canonical_url` field still wins when set, so syndication overrides still work.

```typescript
const seo = await extractSEO(post, {
  siteName: siteConfig.siteName,
  contentLocale: event.locals.contentLocale,
  currentUrl: `${siteConfig.siteUrl}${url.pathname}`,
  translations: post.translations, // from includeTranslations: true
  ogType: 'article'
});
```

## Image Transformations & Responsive Images

Images are transformed on-the-fly with caching for performance:

```typescript
// Single images - exact dimensions for your design
const heroImage = getImage('file-id', { width: 1400, height: 800, quality: 90 });
const cardImage = getImage('file-id', { width: 400, height: 250, quality: 85 });
const avatar = getImage('file-id', { width: 100, height: 100, quality: 90 });

// Different formats and resize modes
const webpImage = getImage('file-id', { width: 800, format: 'webp' });
const coverImage = getImage('file-id', { width: 400, height: 300, resize: 'cover' });
const containImage = getImage('file-id', { width: 400, height: 300, resize: 'contain' });

// Responsive images with automatic srcset generation
const responsive = getImage('file-id', {
  responsive: true,
  widths: [400, 800, 1200],
  aspectRatio: 16 / 9,
  quality: 85,
  sizes: '(max-width: 768px) 100vw, 50vw'
});

// Advanced responsive with custom descriptors
const retina = getImage('logo.png', {
  responsive: true,
  variants: [
    { width: 200, descriptor: '1x' },
    { width: 400, descriptor: '2x' }
  ]
});
```

### Editing images and focal points

Editors can crop, rotate and flip an image, and set its focal point, from the
media library (**Edit image** on an image's details). The edits apply to the
file everywhere it is used:

- Crops, rotations and flips are rendered into a copy of the upload, which the
  file's `url` then points at. The upload itself is kept, so re-editing starts
  from it and **Reset** restores it. **Save as copy** creates a separate file
  instead.
- The focal point changes no pixels. It decides what stays in view when a
  transform crops the image to another shape (`cover` with both a width and a
  height). Pass the file object rather than its id and `getImage()` picks the
  focal point up itself; with an id it is applied when the image is
  generated. On Cloudflare it becomes `gravity`.

A file field can also crop each use on its own, see the `crop` option under
File Fields in [Field Types]({{ site.baseurl }}{% link core-concepts/field-types.md %}). `getImage()` reads that
crop from the file object, cuts it first and sizes the result, and the focal
point is then not used. Cropped uses are always served by sailor's own
transform endpoint, since transform services take no crop.

```typescript
// Same image, three shapes; each crop keeps the focal point in view.
const hero = getImage(page.image, { aspectRatio: 21 / 9 });
const card = getImage(page.image, { width: 400, height: 400 });
```

### Image dimensions

Every image's file row stores its `width` and `height` in pixels, as it displays
(EXIF orientation applied, and after any crop or rotation). Use them to set
`width`/`height` on an `<img>` so the browser reserves the space before it loads.
They are recorded on upload, edit, reset and replace, and are `null` for files
that are not images.

Images stored before sailor kept sizes, or imported from storage, have none
until you run:

```bash
npx sailor files:dimensions
```

Like `search:reindex`, it loads the app through Vite, so it needs a
development install.

### The two hops, and why return visits feel slow

On S3 or R2, a transform URL does not serve bytes. It answers with a 302 to the
cached variant, so the image never streams through Node. That means two round
trips: one to your origin for the redirect, one to storage for the bytes.

The variant is immutable and cached for a year. The redirect is cached for five
minutes. So a returning visitor still pays an origin round trip per image, even
though the bytes are already in their browser. On a page with a dozen images
that is the dominant cost.

Raise it when nothing clears the cache outside the CMS:

```typescript
cache: {
  enabled: true,
  maxSize: '1GB',
  redirectMaxAge: 86400
}
```

The default is deliberately short. A browser holding this redirect will not ask
your origin again until it expires, so if something deletes the cache out of
band, by clearing the bucket prefix by hand, those browsers point at an object
that no longer exists and nothing can tell them otherwise. Purging through
Settings > Storage has the same effect for up to `redirectMaxAge`.

Behind a CDN there is a second option: cache the redirect at the edge with a
rule on `/sailor/api/images/transform*`. Your origin is then hit once per
variant per `redirectMaxAge` instead of once per visitor. Keep the rule scoped
to that path; the rest of `/sailor/` is admin and must not be cached.

### Where the resizing happens

By default Sailor resizes images itself with sharp and caches the results, so
the first request for a given size pays the transform cost and later ones are
served from cache. Nothing needs configuring for this.

If you would rather resize at the edge, point `storage.images.transform` at a
service in `templates/settings.ts`. Every `getImage()` and `getFileUrl()` call
then returns that service's URL instead, so no calling code changes.

```typescript
// templates/settings.ts
storage: {
  images: {
    transform: {
      provider: 'cloudflare';
    }
  }
}
```

`cloudflare` requires Image Resizing to be enabled on the zone, and the images
must be served from a hostname inside that zone. An R2 bucket on its default
`pub-….r2.dev` URL does not qualify, so a bucket needs a custom domain in front
of it before this provider can work. That is a deploy change, not a code one,
but it decides whether the option is available to you at all.

It is worth
using mainly for `format=auto`: Cloudflare negotiates AVIF per request, which
the local pipeline does not do, and it costs no more than a fixed format
because one `format=auto` URL is billed as a single transformation however
many formats it actually serves.

Billing is per unique combination of source image and options, counted per
calendar month and reset each month. Each width in your `breakpoints` is a
separate transformation, so the default four breakpoints mean one responsive
image costs four. That also means inconsistent call sites cost real money:
asking for the same image at `quality: 85` in one component and `quality: 90`
in another doubles it. Pick a set of sizes and stick to them.

Prewarming is skipped automatically when a provider is set, since those cached
variants would never be read.

For anything else, give a URL template:

```typescript
transform: {
  provider: 'custom',
  url: 'https://img.example.com/{width}x{height}/{url}'
}
```

Placeholders are `{url}` (percent-encoded source), `{rawUrl}`, `{width}`,
`{height}`, `{quality}`, `{format}`, `{fit}`, and `{focusX}`/`{focusY}` (the
focal point in fractions, set only for a `cover` crop with both dimensions). Any option you do not pass at
the call site becomes an empty string, so write a template your service
tolerates blanks in.

Services that require a signed URL, imgproxy and Cloudinary among them, are not
supported. These URLs are built in the browser as well as on the server, so a
signing key placed here would be public.

Set `provider: 'local'`, or leave `transform` out, to keep Sailor's own
pipeline. A provider that is only half-configured falls back to it rather than
producing broken images.

### Using Responsive Images in Svelte

```svelte
<!-- Option 1: Responsive object destructuring (explicit control) -->
{#if post.featured_image}
  {@const { src, srcset, sizes } = getImage(post.featured_image, {
    aspectRatio: 16 / 9
  })}
  <img {src} {srcset} {sizes} alt={post.title} />
{/if}

<!-- Option 2: Complete HTML generation (super clean!) -->
{@html getImage(post.featured_image, {
  html: true,
  alt: post.title,
  fallback: 'https://example.com/placeholder.jpg',
  class: 'featured-image',
  aspectRatio: 16 / 9
})}

<!-- Perfect for loops with fallback -->
{#each posts.items as post}
  {@html getImage(post.featured_image, {
    html: true,
    alt: post.title,
    fallback: '/images/post-placeholder.jpg',
    class: 'post-thumbnail',
    aspectRatio: 4 / 3
  })}
{/each}

<!-- Hero with custom breakpoints -->
{@html getImage(hero.background_image, {
  html: true,
  alt: 'Hero banner',
  class: 'hero-bg',
  widths: [800, 1200, 1600],
  aspectRatio: 21 / 9
})}

<!-- Smaller images (avatars work great with responsive too!) -->
{@html getImage(post.avatar, {
  html: true,
  alt: 'Author avatar',
  class: 'avatar',
  widths: [50, 100, 150],
  aspectRatio: 1
})}
```

## Working with Blocks

Collections load blocks by default. File fields contain complete file objects:

```svelte
<script>
  // In +page.server.ts
  // const page = await getCollections('pages', { itemSlug: 'home' });

  let { data } = $props();
</script>

{#each data.page.blocks as block}
  {#if block.blockType === 'hero'}
    <section class="hero">
      <h1>{block.headline}</h1>
      {#if block.background_image}
        <img src={block.background_image.url} alt={block.background_image.alt} />
      {/if}
    </section>
  {/if}
{/each}
```

To let editors change blocks right on the page, spread `edit()` from `sailorcms/utils/edit` onto them. See [On-Page Editing]({{ site.baseurl }}{% link core-concepts/on-page-editing.md %}).

## Working with Content

Use content utilities to handle TipTap JSON content and create excerpts:

```svelte
<script>
  import { renderContent, getExcerpt } from 'sailorcms/utils/content/index';

  let { data } = $props();
  const excerpt = getExcerpt(data.post.content, 160);
</script>

<article>
  <h1>{data.post.title}</h1>
  <p class="excerpt">{excerpt}</p>

  <!-- Render TipTap content as HTML -->
  <div class="content">
    {@html renderContent(data.post.content)}
  </div>
</article>
```

## Common Patterns

### Blog List

```typescript
// +page.server.ts
import { getCollections } from 'sailorcms/utils/index';
import type { Post } from '$sailor/generated/types';

export async function load() {
  const posts = await getCollections<Post>('posts');
  return { posts }; // posts.items contains typed array with .url property
}
```

### Blog with Pagination

```typescript
// +page.server.ts
import { getCollections } from 'sailorcms/utils/index';
import type { Post } from '$sailor/generated/types';

export async function load({ url }) {
  const page = Number(url.searchParams.get('page')) || 1;

  const posts = await getCollections<Post>('posts', {
    limit: 10,
    currentPage: page,
    baseUrl: '/blog'
  });

  return { posts };
}
```

### Navigation Menu

```typescript
// +layout.server.ts
import { getGlobals, getSiteSettings } from 'sailorcms/utils/index';
import type { Menu } from '$sailor/generated/types';

export async function load() {
  const navigation = await getGlobals<Menu>('menus');
  const config = await getSiteSettings();

  return { navigation, config };
}
```

### Single Post Page

```typescript
// +page.server.ts
import { getCollections, getSiteSettings } from 'sailorcms/utils/index';
import { extractSEO, generateMetaTags, generateJsonLd } from 'sailorcms/utils/content/seo';
import type { Post } from '$sailor/generated/types';

export async function load({ params }) {
  const post = await getCollections<Post>('posts', {
    itemSlug: params.slug,
    includeBreadcrumbs: true,
    includeAuthors: true
  });

  const siteConfig = await getSiteSettings();
  const authorName = post.author && typeof post.author === 'object' ? post.author.name : undefined;

  const seo = await extractSEO(post, {
    siteName: siteConfig.siteName,
    siteLang: siteConfig.siteLang,
    ogType: 'article',
    authorName
  });
  const metaTags = generateMetaTags(seo);
  const jsonLd = await generateJsonLd(post, {
    type: 'article',
    siteName: siteConfig.siteName,
    siteUrl: siteConfig.siteUrl,
    authorName
  });

  return { post, metaTags, jsonLd };
}
```

## Error Handling

All functions return safe defaults on errors:

```typescript
// Safe defaults - no try/catch needed
const posts = await getCollections('nonexistent'); // { items: [], total: 0, hasMore: false }
const post = await getCollections('posts', { itemSlug: 'missing' }); // null
const menus = await getGlobals('missing'); // { items: [], total: 0 }
const menu = await getGlobals('menus', { itemSlug: 'missing' }); // null
```

## Image Options

SVGs come back as they are, whatever the options ask for: resizing or converting a vector would only rasterise it. So `getImage(file, { width: 800, format: 'webp' })` is safe for any image, photo or logo.

**Basic Transform Options:**

- `width`: `number` - Desired width in pixels
- `height`: `number` - Desired height in pixels
- `quality`: `number` - Image quality (1-100, default: 85)
- `format`: `'jpg' | 'png' | 'webp'` - Output format
- `resize`: `'cover' | 'contain' | 'fill' | 'inside' | 'outside'` - How to fit image in dimensions (default: 'cover')
- `position`: crop anchor for `cover`, e.g. `'top'` or `'attention'`
- `focus`: `{ x, y }` - point to keep in view when `cover` crops to a width and height, in fractions of the image. Overrides `position`. Filled in automatically from the file's focal point, see below

**HTML Generation Options:**

- `html`: `true` - Return complete HTML `<img>` tag instead of URL/object
- `alt`: `string` - Alt text for the image
- `fallback`: `string` - Fallback image URL when main image is missing
- `class`: `string` - CSS class name(s) to add to the image

**Responsive Image Options (always enabled):**

- `widths`: `number[]` - Array of widths for srcset (uses CMS defaults: [375, 768, 1200, 1600])
- `aspectRatio`: `number` - Aspect ratio for calculating heights (e.g., 16/9, 4/3)
- `sizes`: `string` - HTML sizes attribute (auto-generated if not provided)

**Customizing Defaults:**

- Use `setDefaultBreakpoints([375, 768, 1024])` to override CMS defaults
- Use `getDefaultBreakpoints()` to get current defaults

## UI Utilities

```typescript
import {
  buildNavigationTree,
  generateBreadcrumbs,
  createPagination,
  formatDate,
  timeAgo,
  sortByDate
} from 'sailorcms/utils/ui/index';

// Build hierarchical navigation tree from flat items
const tree = buildNavigationTree(pages.items);

// Generate breadcrumb trail
const breadcrumbs = generateBreadcrumbs(page);

// Create pagination object
const pagination = createPagination({
  total: 100,
  pageSize: 10,
  currentPage: 3,
  baseUrl: '/blog'
});

// Format dates
const formatted = formatDate(post.created_at); // "Jan 15, 2024"
const relative = timeAgo(post.created_at); // "2 days ago"

// Sort items by date
const sorted = sortByDate(items, 'created_at', 'desc');
```

## Type Safety

All utilities provide full TypeScript support with generics:

```typescript
import type { Post, Page, Menu, Category } from '$sailor/generated/types';

// Fully typed collection results
const posts = await getCollections<Post>('posts');
posts.items[0].title; // ✓ Typed as string
posts.items[0].content; // ✓ Typed correctly

// Fully typed single items
const post = await getCollections<Post>('posts', { itemSlug: 'my-post' });
if (post) {
  post.title; // ✓ Typed as string
  post.url; // ✓ Auto-generated URL property
}

// Fully typed globals
const menus = await getGlobals<Menu>('menus');
menus.items[0].name; // ✓ Typed correctly
```

These utilities provide clean, predictable APIs with excellent TypeScript support and consistent return types following SOLID principles.
