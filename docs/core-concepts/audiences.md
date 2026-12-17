---
layout: default
title: Audiences
parent: Core Concepts
nav_order: 9
---

# Audiences

One page, two or three kinds of visitor, each seeing the blocks meant for them: private and business customers, members and visitors, developers and business, markets, A/B variants. Declare the sides once in settings, and every block and block group gets a **Shown to** setting. No template changes.

## Settings

```ts
// templates/settings.ts
content: {
  audiences: {
    label: 'Shown to', // optional: the setting's name in the admin
    options: [
      { value: 'developers', label: 'Developers' },
      { value: 'business', label: 'Business' }
    ],
    default: 'business' // the side a visitor sees before choosing; defaults to the first
  }
}
```

Run `npx sailor db:update` after adding it. One audience setting per site.

## Editing

- **Shown to** sits under the anchor in each block's and group's settings (the settings icon). Tick the sides it's for; none ticked shows it to everyone, which is also what a new block gets.
- Blocks and groups for some sides only show those sides as tags.
- The **audience menu** in the editor's header, after the language, shows only what the chosen side sees, in the page route and the editor. Blocks keep their page numbers, so the gaps show where the other sides' blocks are.
- Blocks belong to their translation, so each language sets its sides on its own blocks.
- MCP: `describe_type` lists the sides, `get_item` returns `audiences` as a list, and `update_item` takes one (`[]` for everyone). An unknown side is refused.

## The site: visitors pick their side

The default. Every side's blocks go out in the page, so it's the same HTML for everyone and caches as one response. Spread `blockAttrs` on each block's wrapper and `blockGroupAttrs` on each group, as for [anchors](templates.md#anchors):

```svelte
<section {...blockAttrs(block)}><MyBlock {block} /></section>
```

They add `data-audiences="developers"` to one-sided blocks. `handleSailorHooks` then adds to every page:

- `data-audience="<default>"` on `<html>`, and CSS that hides blocks for the other sides. Without JavaScript, and for search engines, the default side shows.
- A script in `<head>` that picks the side from `?for=<side>` or the `sailor_audience` cookie before the page is drawn, so there's no flash of the wrong side.
- A script at the end of `<body>` that gives the visible side's blocks the plain anchor ids (below).

The scripts take SvelteKit's CSP nonce when there is one.

Switch sides with `sailorcms/utils/audience`:

```svelte
<script>
  import { audience, setAudience, watchAudience } from 'sailorcms/utils/audience';
  watchAudience(); // once, in the root layout
</script>

<button aria-pressed={audience.current === 'business'} onclick={() => setAudience('business')}>
  Business
</button>
```

- `audience.current`: the side showing, reactive. While the page hydrates it's the default side, as the server rendered it, then the visitor's.
- `setAudience(side)`: shows that side at once, remembers it in the cookie, takes `?for=` out of the address bar and fires `sailor:audience` on `window`, for block scripts (a video, scroll tracking) that should act only while their block shows.
- `watchAudience()`: follows `?for=` on every navigation, client-side ones and links in content included, and takes it out of the address bar.
- `audienceHref(side)`: a link to the page showing that side, `/?for=developers`, to share or link from elsewhere.
- `imageLoading(block)`: `'lazy'` for one-sided blocks. Lazy images in hidden blocks never load; ones already in view load right away.

```svelte
<img {src} {alt} loading={imageLoading(block)} />
```

**Hide only with CSS.** Don't filter blocks by side in a component: the server doesn't know the visitor's side, so the browser would render different blocks than the server sent, and hydration breaks.

**Anchors.** Blocks for different sides can share an anchor (`#features` on both). The visible side's block gets the plain id and the others get the side added (`features--developers`), so `/#features` lands on the one showing. `blockAttrs` keeps the ids right when Svelte renders the block again.

## The site: the site picks the side

For members and visitors, markets, A/B tests: pick the side on the server, from the session, a cookie, a geo header or a sticky random pick.

```ts
// src/hooks.server.ts
handleSailorHooks(event, resolve, {
  resolveAudience: (event) => (event.locals.user ? 'members' : 'visitors')
});
```

Sailor sets `event.locals.audience` to the side (the default when the hook returns something else) and adds none of the scripts or CSS. Render only that side's blocks:

```ts
import { visibleBlocks } from 'sailorcms/utils/blocks';

const blocks = visibleBlocks(page.blocks, event.locals.audience);
```

`visibleBlocks` leaves out groups along with their blocks, and clears the audiences on what it keeps, so anchors render as plain ids.

## Good to know

- **Not access control.** When visitors pick, every side is in the HTML. Anything private needs a server-side check.
- **Caching.** Visitors pick: one cached page. The site picks: the page differs per visitor, so set `Vary` on what `resolveAudience` reads, or cache it privately.
- **Search engines** see every side when visitors pick, both sides' headings included; it's one page, so mixed snippets are expected. When the site picks, they see the side `resolveAudience` gives them, usually the default.
- **Markets or languages.** Use a [translation](content-translation.md) when the words differ (`en-GB`, `en-US`), and an audience when only prices, shipping or contact details do.
- **Search** indexes every side's text with its page.
