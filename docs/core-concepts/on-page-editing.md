---
layout: default
title: On-Page Editing
parent: Core Concepts
nav_order: 5
---

# On-Page Editing

Editors can change content right on your site: click a heading and type, click rich text and get a toolbar, click an image and pick another. You decide which parts of your templates can be edited by marking them with `edit()`.

Changes are published when saved. Each save shows an **Undo**, and records a revision of the whole item, so it can also be restored from the admin later.

## Turning it on

Edit mode lives in the site widget, so your site layout needs it:

```svelte
<script lang="ts">
  import AuthWidget from 'sailorcms/components/sailor/AuthWidget.svelte';
</script>

{@render children()}

<AuthWidget />
```

A signed-in user who may update content sees **Edit on page** in the widget. Turning it on reloads the page's data with what the editor needs; turning it off goes back to the plain page. Visitors and other users never get the editor or the extra markup.

## Marking up a template

Spread `edit()` onto the element that shows an item, a block, or one of their fields:

```svelte
<script lang="ts">
  import { edit } from 'sailorcms/utils/edit';
</script>

<article {...edit(data.page)}>
  <h1 {...edit(data.page, 'title')}>{data.page.title}</h1>

  {#each data.page.blocks as block (block.id)}
    <section {...edit(block)}>
      <h2 {...edit(block, 'title')}>{block.title}</h2>
      <div class="prose" {...edit(block, 'content')}>{@html block.content}</div>
    </section>
  {/each}
</article>
```

- `edit(item)` or `edit(block)` outlines it on hover, with a badge naming it, the fields the page doesn't show, and a link to open it in the admin.
- `edit(item, 'field')` makes that field editable where it is.

For visitors `edit()` returns nothing, so the HTML is the same as without it.

The item or block must come from `getCollections` or `getGlobals` (blocks through `includeBlocks`). Those add the reference `edit()` reads, and only for an editor in edit mode. It reads what to edit from that reference too, not from the object, so field names are always the template's.

That holds wherever the data is loaded: in a `load` function, or in a remote `query()` awaited in a component. A query called from a site page in edit mode gets the references; one called from the admin doesn't.

A click on a marked field starts editing, even inside a link or a button: the link doesn't navigate and the button doesn't fire. Content that is hidden or `inert`, like the slides of a carousel that aren't showing, can't be clicked, so only what is showing can be edited.

### Your own view-models

Many sites map content into their own shape before rendering it: images resolved, fields renamed. The reference doesn't survive that on its own, so carry it with `withEdit`:

```ts
import { withEdit } from 'sailorcms/utils/edit';

const services = items.map((s) =>
  withEdit({ name: s.title, summary: s.excerpt, icon: getImage(s.icon).src }, s)
);
```

The template then marks the view-model with the template's field names:

```svelte
<h3 {...edit(service, 'title')}>{service.name}</h3>
```

### Blocks in their own components

A block renderer that hands fields to components as props should hand the block along too, typed as `EditSource`:

```svelte
<script lang="ts">
  import { edit, type EditSource } from 'sailorcms/utils/edit';

  let { title, block }: { title: string; block?: EditSource } = $props();
</script>

<section {...edit(block)}>
  <h2 {...edit(block, 'title')}>{title}</h2>
</section>
```

## What can be edited

| Field type                   | On the page                                                                                                                                                                                  |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `string`, `text`, `textarea` | Typed in place, with the field's `marks` if it has any. Enter saves single-line fields, Ctrl+Enter saves `textarea`, Esc cancels.                                                            |
| `wysiwyg`                    | Edited in place with a toolbar (bold, italic, underline, headings, lists, links). Ctrl+Enter saves.                                                                                          |
| `select`, `boolean`, `date`  | A click opens the options (Yes and No for a boolean) or a calendar by the field. Picking one saves it. A choice that only changes the layout, like an image position, is set from the badge. |
| `file` with images           | A click opens the admin's file picker: search, upload, and drag to order when a field takes several. Closing it saves.                                                                       |
| Everything else              | **Open in admin** on the badge; so is `status`, which has its own rules.                                                                                                                     |

The rich text editor uses your element as its root, so your site's styles (`.prose p`, spacing, fonts) apply while editing. The editing tools themselves look like the admin on any site: the file picker is the admin's own, in a shadow root with Sailor's stylesheet, so your styles don't reach it and its styles don't reach your page.

### An accent word in a heading

A `string` or `text` field can allow a few marks, for an accent word or a bit of emphasis in one line:

```ts
title: { type: 'string', label: 'Title', marks: ['italic'] }
```

It is stored as inline HTML, `Hva vi <em>gjør</em>`, with no paragraph around it, so render it with `{@html}`. On the page the toolbar offers just those marks (`bold`, `italic`, `underline`), and Enter still saves. In the admin the field is a one-line input with the same buttons, and Ctrl+B, Ctrl+I and Ctrl+U. Keep marks off a template's title field: the admin shows titles as plain text in lists.

### Fields the page doesn't show

A field that is empty is often not shown at all, for example behind `{#if block.subtitle}`, and some fields a template never shows. Either way there is nothing to click, so the block's badge offers them under **Fields**, with a count: a **+** marks an empty one, a pencil one with a value. Each opens a small editor, or the file picker, with what is stored. **Open in admin** is at the bottom of the same menu. Core and SEO fields are left out.

If you add a field your template never shows, it is still saved, and the message says the page doesn't show it.

To keep a field off the badge everywhere, for example a URL that is rarely edited on the page, set `offer: false` on it in the template. To narrow it for one mark, pass the fields it should offer, or `false` for none. This helps when one global feeds several parts of a page:

```svelte
<form {...edit(copy, { offer: ['callbackButton', 'callbackSuccess'] })}>
```

### Rows of a list

The rows of an array field, such as a features block's `features`, carry a ref of their own, so they are marked like a block. Mark the row and its fields with the row itself:

```svelte
<ul class="features">
  {#each block.features as feature (feature.id)}
    <li {...edit(feature)}>
      <h3 {...edit(feature, 'title')}>{feature.title}</h3>
      <p {...edit(feature, 'content')}>{feature.content}</p>
    </li>
  {/each}
</ul>
```

Its text and image fields are edited in place, and the row's badge offers the fields the page doesn't show, as a block's does. Rows of nested arrays, and of an item's or a global's own arrays, work the same way. A change saves just that field of that row; the other rows stay as they are, and it is recorded in the page's revisions. Adding, removing and reordering rows is done in the admin.

### Several images

Mark each image too, by passing it as `item`. A click on an image then replaces just that one, and hovering it shows a toolbar to drag it to another place, remove it, or edit all of them in the picker:

```svelte
<ul class="gallery" {...edit(block, 'images')}>
  {#each block.images as image (image.id)}
    <li {...edit(block, 'images', { item: image })}>
      <img src={getImage(image.id, { width: 600 }).src} alt={image.alt ?? ''} />
    </li>
  {/each}
</ul>
```

Without the per-image marks, a click anywhere on the list opens the picker for all of them. On a touch screen, which has no hover, the first tap on an image shows its toolbar and a second tap replaces it.

### Images in a background

An element can carry both the block and a field. Here a click on the hero's text edits the text, and a click anywhere else on the hero picks its background image:

```svelte
<section
  class="hero"
  style:--image="url('{image}')"
  {...edit(block)}
  {...edit(block, 'background_image')}
>
  <h1 {...edit(block, 'title')}>{block.title}</h1>
</section>
```

## Tips

- **Fallbacks.** Editing starts from what is stored, not from what is on screen. With `{block.title || data.page.title}`, an empty block title shows the page title, but editing it fills in the block's own title. Pass what the page shows as a placeholder, and editing the empty field shows it greyed out: `edit(block, 'title', { placeholder: data.page.title })`.
- **Translations.** On a translated item, edits go to the language being shown.
- **Revisions.** Each on-page save records the whole item as a revision, the same as a save in the admin, and a block's change is recorded on its page. Templates without `revisions` keep none.
