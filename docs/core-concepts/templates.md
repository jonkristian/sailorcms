---
layout: default
title: Templates
parent: Core Concepts
nav_order: 1
---

# Templates Guide

## What are Templates?

Templates in Sailor are TypeScript definitions that describe your content structure. Think of them as blueprints that tell the CMS:

- **What content types** you want to manage (posts, pages, products, etc.)
- **What fields** each content type should have (title, content, images, etc.)
- **How the content should behave** (SEO options, blocks support, URL structure)

## How Templates Work

1. **Define**: Write TypeScript templates describing your content structure
2. **Generate**: Sailor automatically creates database tables, admin forms, and TypeScript types
3. **Use**: Start creating and managing content through the admin interface
4. **Display**: Use the generated utilities to fetch and display content in your frontend

## Benefits

- **No Database Setup**: Sailor handles all the drizzle database schema generation
- **Type Safety**: Full TypeScript support with auto-generated types
- **Admin UI**: Beautiful, responsive admin interface automatically generated
- **Flexible**: Easy to modify and extend as your needs change
- **Consistent**: Standardized approach across all your content types

## Template Types

Sailor supports three main template types:

- **Collections**: Content with multiple entries (blog posts, pages, products)
- **Blocks**: Reusable content components (hero sections, galleries, features)
- **Globals**: Site-wide content (settings, menus, configuration)

---

## Common Template Structure

All templates share these core elements:

```typescript
export const myTemplate = {
  name: { singular: 'Item', plural: 'Items' },
  slug: 'items',
  description: 'Description of this content type',
  icon: 'FileText', // Optional: sidebar icon
  options: {
    // Template-specific options
  },
  fields: {
    // Your custom fields
  }
};
```

### Available Icons

Collections and globals automatically appear in the admin sidebar with these icons:
`FileText`, `Layout`, `FolderTree`, `HelpCircle`, `Menu`, `Settings`, `Image`, `Users`, `Calendar`, `Tag`, `Database`, `Globe`, `ShoppingCart`, `BarChart`

### Core Fields

**Collections & Repeatable Globals** automatically include:

- `id` - UUID primary key
- `title` - Display name (required)
- `slug` - URL-friendly identifier (required, unique)
- `status` - Published/draft status (enum: 'draft' | 'published' | 'private' | 'archived')
- `author` - Content creator (user ID, auto-populated, hidden by default)
- `sort` - Manual ordering for drag-and-drop
- `parent_id` - Parent item for hierarchical relationships (hidden by default)
- `created_at` / `updated_at` - Timestamps
- `last_modified_by` - User who last modified the item (hidden by default)

**Flat Globals** (`dataType: 'flat'`) only include:

- `id` - UUID primary key
- `created_at` / `updated_at` - Timestamps

**Blocks** include:

- `title` - Optional display name
- `sort` - Manual ordering (required)

## Collections

Content types with multiple entries (posts, pages, products).

### Basic Collection

```typescript
// src/lib/sailor/templates/collections/posts.ts
import type { CollectionDefinition } from 'sailorcms/core/types';

export const postsCollection: CollectionDefinition = {
  name: { singular: 'Post', plural: 'Posts' },
  slug: 'posts',
  description: 'Blog posts with rich content',
  icon: 'FileText',
  options: {
    titleField: 'title',
    seo: true,
    blocks: true,
    basePath: '/blog/',
    sortable: true
  },
  fields: {
    excerpt: {
      type: 'textarea',
      label: 'Excerpt',
      description: 'Short summary of the post'
    },
    content: {
      type: 'richText',
      label: 'Content'
    },
    featured_image: {
      type: 'file',
      label: 'Featured Image',
      items: { fileType: 'image' }
    },
    tags: {
      type: 'tags',
      label: 'Tags'
    }
  }
};
```

### Collection Options

| Option       | Type                          | Description                                                                                                                                                                                                                                                                                                             |
| ------------ | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `titleField` | `string`                      | Field to display in admin lists and overviews                                                                                                                                                                                                                                                                           |
| `seo`        | `boolean`                     | Adds SEO fields (meta_title, meta_description, og_title, og_description, og_image, canonical_url, noindex)                                                                                                                                                                                                              |
| `blocks`     | `boolean`                     | Enable/disable blocks functionality (default: `true`)                                                                                                                                                                                                                                                                   |
| `basePath`   | `string`                      | Where the collection's items live on the site (default `/<collection>/`). An item's URL is the `basePath`, its parents' slugs, then its slug; the home page is at `/`. Used for `.url`, the admin preview button, the sitemap and redirects. Canonical URLs are opt-in and only emitted when an author fills the field. |
| `sortable`   | `boolean`                     | Enable drag-and-drop sorting on the collection table                                                                                                                                                                                                                                                                    |
| `nestable`   | `boolean`                     | Enable parent-child hierarchical relationships                                                                                                                                                                                                                                                                          |
| `revisions`  | `boolean \| { keep: number }` | Snapshot a revision on every save. `true` keeps the last 50; pass `{ keep: N }` to override. See [Revisions](#revisions) below.                                                                                                                                                                                         |
| `homepage`   | `boolean`                     | Offer a **Home page** switch in the editor, so any item here can be the page at `/`. Without it, the switch shows in the collection named in `content.home`, or failing that one with the slug `pages`.                                                                                                                 |

### Localization

`localized: true` (declared at the top of the template, not in `options`) opts the collection into per-locale translations: editable fields move to a `_locales` sibling table, each translation owns its own slug / status / blocks / file picks. See [Content Translation]({{ site.baseurl }}{% link core-concepts/content-translation.md %}).

### Registration

Register in `src/lib/sailor/templates/collections/index.ts`:

```typescript
export { postsCollection as posts } from './posts';
export { productsCollection as products } from './products';
```

## Blocks

Reusable content components for flexible layouts.

### Basic Block

```typescript
// src/lib/sailor/templates/blocks/hero.ts
export const heroBlock = {
  name: 'Hero Section',
  slug: 'hero',
  description: 'Large banner with title and background image',
  icon: 'PanelTop', // Optional Lucide icon name, shown in the block picker
  category: 'Layout', // Optional, groups block types in the block picker
  options: {
    titleField: 'title' // Field to display as title in block view
  },
  fields: {
    title: {
      type: 'string',
      required: true,
      label: 'Title'
    },
    subtitle: {
      type: 'string',
      label: 'Subtitle'
    },
    background_image: {
      type: 'file',
      label: 'Background Image',
      items: { fileType: 'image' }
    },
    cta_buttons: {
      type: 'array',
      label: 'CTA Buttons',
      items: {
        type: 'object',
        label: 'Button',
        properties: {
          text: { type: 'string', label: 'Button Text' },
          url: { type: 'string', label: 'Button URL' },
          style: {
            type: 'select',
            label: 'Button Style',
            options: [
              { label: 'Primary', value: 'primary' },
              { label: 'Secondary', value: 'secondary' }
            ]
          }
        }
      }
    }
  }
};
```

### Block Scoping

Limit which block types are available for specific collections:

```typescript
fields: {
  layout: {
    type: 'blocks',
    label: 'Page Layout',
    blocks: ['hero', 'richText', 'gallery'] // Only these block types allowed
  }
}
```

### Registration

Register in `src/lib/sailor/templates/blocks/index.ts`:

```typescript
export { heroBlock as hero } from './hero';
export { galleryBlock as gallery } from './gallery';
```

### Block Grouping

Any blocks-enabled collection can group blocks into containers. A group is a
structural wrapper carrying its own settings; each block stores a nullable
`group_id` (the group's uuid — `null` = root). Grouping is **always available**
when `blocks: true`; nothing to declare per-collection.

In the editor, click the **group icon** on any block to wrap it in a new group,
then drag other blocks into that group. A group holds blocks one level deep (no
group-in-group). The group's gear icon opens its settings. Group structure is
**per-locale** for localized collections, matching how blocks are stored.

#### Configuring group settings

Block groups are configured in **`settings.ts`** under `blocks.groups` — they're
a core feature you turn on/off and shape, not user content templates.

- **Opt-in** — declaring the `blocks.groups` block enables the feature. Omit it
  (or set `enabled: false`) and it's off entirely: no `block_groups` table, no
  editor grouping UI, flat public reads.
- **`fields`** — what a group can configure, **developer-defined**, using the
  same field-definition format as blocks (types: `string`, `number`, `boolean`,
  `select`, `color`). These become columns on the `block_groups` table and render
  in the settings popover via `FieldRenderer`. Omit to use Sailor's default
  layout set.

```typescript
// src/lib/sailor/templates/settings.ts
export const settings: Partial<CMSSettings> = {
  blocks: {
    groups: {
      enabled: true,
      fields: {
        layout: {
          type: 'select',
          label: 'Layout',
          default: 'stack',
          options: [
            { label: 'Stack', value: 'stack' },
            { label: 'Grid', value: 'grid' },
            { label: 'Flex', value: 'flex' }
          ]
        },
        gap: { type: 'string', label: 'Gap' },
        background: { type: 'color', label: 'Background' }
      }
    }
  }
};
```

Run `npx sailor db:update` after changing `fields` (keys are snake_case column
names).

#### Rendering on the frontend

`getBlockTree(page.id)` (alias of `loadGroupedBlocksForCollection`) returns the
ordered list of root items — each is either a block or a group node. Groups carry
your configured keys plus a `blocks` array of children. Sailor imposes no group
markup or styling; render groups however your design system dictates.

`blockGroupAttrs(group)` (`sailorcms/utils/blocks`) is an optional mechanical aid:
it maps the group's configured values onto spreadable `data-*` attributes (derived
from your fields), so you write the visual mapping **once in CSS** instead of
per-render. It bakes in no styling — all decisions stay in your stylesheet.

#### Anchors

Every block and group has an anchor, set first in its settings (the settings
icon on the block or group). It's the id a link jumps to, so `#contact` scrolls
to the block anchored `contact`. `blockGroupAttrs(group)` gives a group its
anchor as `id`; spread `blockAttrs(block)` on a block's wrapper for the same.
Both tidy the anchor into a valid id (`Opening hours` → `opening-hours`), and a
copied block leaves its anchor behind.
With [audiences](audiences.md), they also mark which sides a block is for.

```svelte
<script lang="ts">
  import { getBlockTree } from 'sailorcms/utils/data/blocks';
  import { isBlockGroup, blockGroupAttrs, blockAttrs } from 'sailorcms/utils/blocks';
  import MyBlock from '#lib/blocks/MyBlock.svelte';

  let { page } = $props();
  const tree = await getBlockTree(page.id);
</script>

{#each tree as node}
  {#if isBlockGroup(node)}
    <div class="group" {...blockGroupAttrs(node)}>
      {#each node.blocks as b}<section {...blockAttrs(b)}><MyBlock block={b} /></section>{/each}
    </div>
  {:else}
    <section {...blockAttrs(node)}><MyBlock block={node} /></section>
  {/if}
{/each}
```

```css
.group[data-layout='grid'] {
  display: grid;
  grid-template-columns: repeat(var(--cols, 1), 1fr);
}
.group[data-layout='flex'] {
  display: flex;
}
.group[data-columns='2'] {
  --cols: 2;
}
.group[data-gap='4'] {
  gap: 1rem;
}
.group[data-padding='large'] {
  padding: 4rem;
}
@media (max-width: 640px) {
  .group {
    grid-template-columns: 1fr;
  }
}
```

From a **slug-based route** you usually don't have the item id yet — fetch the
item and its grouped tree in one call with `getCollections`, which exposes each
item's `.url` (so you don't derive the permalink yourself):

```ts
const [page] = await getCollections('pages', { itemSlug: slug, includeBlocks: 'grouped' });
// page.blocks is now the tree (blocks + group nodes); page.url is the permalink
```

`includeBlocks: true` keeps `.blocks` flat (back-compat); `'grouped'` makes it
the tree. `loadBlocksForCollection` / `getBlockTree` remain for when you already
have the item id.

## Globals

Site-wide settings and repeatable content.

### Flat Global (Single Entry)

```typescript
// src/lib/sailor/templates/globals/settings.ts
import type { GlobalDefinition } from 'sailorcms/core/types';

export const settingsGlobal: GlobalDefinition = {
  name: { singular: 'Settings', plural: 'Settings' },
  slug: 'settings',
  description: 'Global site configuration',
  icon: 'Settings',
  dataType: 'flat', // Single entry, no title/slug/status fields
  options: {
    titleField: 'site_name'
  },
  fields: {
    site_name: {
      type: 'string',
      required: true,
      label: 'Site Name'
    },
    tagline: {
      type: 'string',
      label: 'Tagline'
    },
    logo: {
      type: 'file',
      label: 'Site Logo',
      items: { fileType: 'image' }
    }
  }
};
```

A flat global keeps its one row under the global's slug as the row id (`id = 'settings'` here). The admin does this for you; a seed or migration script that writes the row itself must do the same, or `getGlobals('settings')` won't find it. `npx sailor doctor` reports a row stored under another id.

### Repeatable Global (Multiple Entries)

```typescript
// src/lib/sailor/templates/globals/menus.ts
export const menusGlobal: GlobalDefinition = {
  name: { singular: 'Menu', plural: 'Menus' },
  slug: 'menus',
  description: 'Navigation menus',
  icon: 'Menu',
  dataType: 'repeatable', // Multiple entries with title/slug/status fields
  options: {
    sortable: true // Enable sorting for menu items
  },
  fields: {
    name: { type: 'string', required: true, label: 'Menu Name' },
    items: {
      type: 'array',
      label: 'Menu Items',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string', label: 'Link Text' },
          url: { type: 'string', label: 'URL' }
        }
      }
    }
  }
};
```

### Global Options

| Option        | Type                          | Description                                                                                                                                                                                                                                                                                                       |
| ------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `titleField`  | `string`                      | Field to display in admin lists and overviews                                                                                                                                                                                                                                                                     |
| `sortable`    | `boolean`                     | Enable manual drag-and-drop sorting in the admin UI                                                                                                                                                                                                                                                               |
| `nestable`    | `boolean`                     | Enable parent-child hierarchical relationships (repeatable only)                                                                                                                                                                                                                                                  |
| `inline`      | `boolean`                     | Edit items inline in the list view rather than navigating to a per-item page (repeatable only)                                                                                                                                                                                                                    |
| `readonly`    | `boolean`                     | Hide create/edit UI; items are display-only                                                                                                                                                                                                                                                                       |
| `defaultView` | `'edit' \| 'read'`            | `'read'` opens existing items in a compact static view with an Edit toggle (good for write-once-then-read content like form submissions). New items always start in edit mode regardless. Default: `'edit'`                                                                                                       |
| `defaultSort` | `{ field, direction}`         | Default sort order for list views                                                                                                                                                                                                                                                                                 |
| `searchable`  | `boolean`                     | Include this global in the frontend `search()` utility                                                                                                                                                                                                                                                            |
| `basePath`    | `string`                      | Repeatable only. Where the items live on the site, e.g. `'/products/'`: the base path, the parents' slugs, then the slug. Gives the items a `.url` (and `breadcrumbs` on a single item), a preview button, sitemap entries, broken-link suggestions and redirects when they move. Without it a global has no URLs |
| `seo`         | `boolean`                     | Repeatable only. Adds the SEO fields, as for collections, in their own card in the editor                                                                                                                                                                                                                         |
| `revisions`   | `boolean \| { keep: number }` | _Coming next round — declared in types, not yet wired into the global save path._ See [Revisions](#revisions) below.                                                                                                                                                                                              |

### Localization (repeatable globals)

`localized: true` at the top of a repeatable global's template (e.g. FAQs, menus) enables per-locale translations. Flat singletons (`dataType: 'flat'`) are not localized in v1. See [Content Translation]({{ site.baseurl }}{% link core-concepts/content-translation.md %}).

### Registration

Register in `src/lib/sailor/templates/globals/index.ts`:

```typescript
export { settingsGlobal as settings } from './settings';
export { menusGlobal as menus } from './menus';
```

## Revisions

Sailor snapshots every save of a collection item so editors can browse history, see what changed, and roll back. It's on by default and keeps the last 50 revisions per item. Change the cap or turn it off per template:

```typescript
export const pagesCollection: CollectionDefinition = {
  // ...
  options: {
    revisions: { keep: 200 } // or `false` to keep none
  }
};
```

**What it stores.** Each save writes one row to a polymorphic `revisions` table holding the whole item as stored after the save (row fields, array fields, blocks, file relations, tags), shaped like the editor's save payload. A save that changes one field, such as an on-page edit, still records the whole item.

**The History dialog.** When revisions are enabled and the item has been saved at least once, a History icon appears in the admin header next to the Payload action. The dialog opens to the most recent revision and lets editors arrow-navigate back through history. The source view is syntax-highlighted JSON; for any older revision it switches to a unified diff against the current state (added lines green, removed lines red).

**Restore.** Clicking _Restore this version_ saves the snapshot back over the item on the server, in the locale it was recorded in. It's a normal save, so search-index updates and a fresh revision row both happen automatically. The restored save itself becomes the new tip of history, so undo-of-restore is just navigating back one entry and restoring again.

**Pruning.** After every save, the writer keeps the newest `keep` revisions for that item and drops the rest. Default is 50.

**Soft-delete vs hard-delete.** Revisions persist through soft-delete so a recovered item still has its history. Permanent purge (`/sailor/recovery`) drops the entity's revisions alongside the row.

**Globals.** Globals record revisions only when `options.revisions` is set, since the admin has no History view for them yet.

## Common Field Types

### Basic Fields

```typescript
fields: {
  // Text
  title: { type: 'string', required: true, label: 'Title' },
  description: { type: 'textarea', label: 'Description' },
  content: { type: 'richText', label: 'Content' },

  // Media
  image: { type: 'file', label: 'Image', items: { fileType: 'image' } },
  gallery: { type: 'file', label: 'Gallery', items: { fileType: 'image', multiple: true } },

  // Selection
  category: { type: 'select', label: 'Category', options: ['News', 'Tutorial', 'Review'] },
  tags: { type: 'tags', label: 'Tags' },

  // Relationships
  author: { type: 'relation', label: 'Author', relation: { type: 'manyToOne', targetCollection: 'users' } },

  // Layout
  layout: { type: 'blocks', label: 'Page Layout' }
}
```

### Field Options

Most fields support these common options:

- `required: boolean` - Make field mandatory
- `label: string` - Display label in admin
- `description: string` - Help text below field
- `hidden: boolean` - Hide field from admin interface
- `default: any` - Default value for new entries

### Relations inside array rows

`one-to-one` / `many-to-one` / `one-to-many` relations declared inside an array's `items.properties` are supported. **`many-to-many` is not** — no junction table is generated, and the save/load paths silently drop values. `db:update` emits a warning if it sees one.

If you need a many-to-many relationship per array row, declare it at the parent entity level instead and link rows by ID.

## Settings Configuration

Customize CMS behavior in `templates/settings.ts`:

```typescript
// src/lib/sailor/templates/settings.ts
import type { CMSSettings } from 'sailorcms/core/settings/types';

export const settings: Partial<CMSSettings> = {
  storage: {
    images: {
      formats: ['webp', 'jpg', 'png'],
      maxFileSize: '10.0MB',
      maxWidth: 2560,
      maxHeight: 2560,
      defaultQuality: 85
    },
    upload: {
      maxFileSize: '10.0MB',
      allowedTypes: ['*/*'],
      folderStructure: 'flat'
    }
  },
  system: {
    debugMode: false
  }
};
```

## Examples

### E-commerce Product

```typescript
export const productsCollection: CollectionDefinition = {
  name: { singular: 'Product', plural: 'Products' },
  slug: 'products',
  description: 'E-commerce products',
  icon: 'ShoppingCart',
  options: {
    titleField: 'name',
    seo: true,
    blocks: false,
    basePath: '/shop/',
    sortable: true
  },
  fields: {
    name: { type: 'string', required: true, label: 'Product Name' },
    price: { type: 'number', required: true, label: 'Price' },
    description: { type: 'wysiwyg', label: 'Description' },
    images: {
      type: 'file',
      label: 'Product Images',
      items: { fileType: 'image', multiple: true }
    },
    category: { type: 'select', label: 'Category', options: ['Electronics', 'Clothing', 'Books'] }
  }
};
```

### Simple Blog Post

```typescript
export const postsCollection: CollectionDefinition = {
  name: { singular: 'Post', plural: 'Posts' },
  slug: 'posts',
  description: 'Blog posts',
  icon: 'FileText',
  options: {
    titleField: 'title',
    seo: true,
    blocks: true,
    basePath: '/blog/',
    sortable: false
  },
  fields: {
    excerpt: { type: 'textarea', label: 'Excerpt' },
    content: { type: 'richText', label: 'Content' },
    featured_image: { type: 'file', label: 'Featured Image', items: { fileType: 'image' } },
    tags: { type: 'tags', label: 'Tags' }
  }
};
```

> **Note**: Many settings like storage provider, S3 credentials, and database URL are configured via environment variables. See `environment-variables.md` for details.
