---
layout: default
title: Core Concepts
nav_order: 4
has_children: true
---

# Core Concepts

Understanding Sailor CMS's fundamental concepts will help you build powerful, type-safe content management systems.

## Template-Driven Architecture

Sailor CMS uses a template-driven approach where you define your content structure using TypeScript. This provides:

- **Type Safety**: Full TypeScript support for your content models
- **Developer Experience**: IntelliSense and compile-time validation
- **Flexibility**: Easy to extend and modify your content structure

## Key Components

### Collections

Collections are your main content types - like blog posts, products, or pages. Each collection is defined by a template that specifies its fields and behavior.

### Blocks

Reusable content components that can be used within collections or as standalone elements. Perfect for building flexible page layouts.

### Globals

Site-wide settings and content that appear across multiple pages, like navigation menus, site settings, or contact information.

### Fields

The building blocks of your content structure. Sailor provides many field types from simple text inputs to complex relationship fields.

### Content Translation

Opt any collection or repeatable global into per-locale translations with `localized: true`. Editors get a locale switcher; each translation owns its own slug, status, blocks, and selections. Read API accepts `locale` + `fallback`.

### On-Page Editing

Mark parts of your templates with `edit()` and editors can change text, rich text and images right on the site, with undo and revisions.

### Connecting Claude

Turn on the MCP server and give Claude, or another assistant, an access token: it reads and edits content as you, within your role and the token's scopes.

### Redirects

Old addresses are sent on to where the content lives now, and addresses that lead nowhere are listed with suggested targets under Settings → Redirects.

### Audiences

Declare the sides of your site in settings, such as private and business customers, and every block gets a Shown to setting. Visitors switch between sides on the same page, or the site picks one for them.

---

## Next Steps

- [Learn about Templates]({{ site.baseurl }}{% link core-concepts/templates.md %})
- [Explore Field Types]({{ site.baseurl }}{% link core-concepts/field-types.md %})
- [Translate Content]({{ site.baseurl }}{% link core-concepts/content-translation.md %})
- [Edit on the Page]({{ site.baseurl }}{% link core-concepts/on-page-editing.md %})
- [Connect Claude]({{ site.baseurl }}{% link core-concepts/connecting-claude.md %})
- [Set up Redirects]({{ site.baseurl }}{% link core-concepts/redirects.md %})
- [Show Blocks per Audience]({{ site.baseurl }}{% link core-concepts/audiences.md %})
