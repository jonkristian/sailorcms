# Sailor CMS

A template-driven headless CMS installed into SvelteKit projects. Templates describe the content; Sailor stores, edits and serves it.

## Content model

**Template**:
The developer-written definition of a **Collection**, **Global** or **Block**: its name, options and **Fields**.
_Avoid_: schema, content type, model

**Collection**:
A **Template** for content with many **Items**, each with its own slug and status, such as posts or pages.

**Global**:
A **Template** for site-wide content. Flat globals hold a single **Item**; repeatable and relational globals hold a list of them.
_Avoid_: setting, singleton (for flat globals, say flat global)

**Block**:
A reusable section placed in an ordered list on a **Collection** **Item**, defined by its own **Template**.
_Avoid_: component, section

**Block group**:
A wrapper that holds **Blocks** one level deep and carries its own layout settings.

**Item**:
One entry of a **Collection** or **Global**.
_Avoid_: entry, record, row, document

**Field**:
A named value on an **Item**, **Block** or array row, declared in a **Template** with a type.

**Core field**:
A **Field** Sailor adds to every **Item** of a kind (title, slug, status, author, sort), which a **Template** may relabel but not remove.

## Translation

**Localized**:
Said of a **Template** whose **Items** can have one **Translation** per locale.

**Translation**:
One locale's version of an **Item** of a **Localized** template. It owns its own content, slug, status, **Blocks**, file picks, **Relation** picks and tags.
_Avoid_: locale row, variant

**Prefill**:
The default locale's **Translation**, offered as a starting draft when an editor opens a locale that has no **Translation** yet. Nothing is stored until it is saved.

**Owner**:
What an **Item**'s child values (array rows, file picks, **Relation** picks, tags) belong to: the **Translation** when the **Item** is **Localized**, otherwise the **Item** itself.
_Avoid_: anchor, parent, entity id

## Relations

**Relation**:
A **Field** that points at **Items** of another **Collection** or **Global**, declared on the owning side.

**Reverse field**:
A **Relation** seen and optionally edited from the side that does not declare it.
_Avoid_: backlink, inverse relation

**Home page**:
The **Item** served at the site root. Set in the editor, stored by id so a slug change can't break it; otherwise the one declared in `content.home`.

## Audiences

**Audience**:
A kind of visitor a page can be shown to, such as developers or business, declared once in `content.audiences`.
_Avoid_: side (in the UI and docs; code may name a variable `side` where `audience` would shadow the runtime's `audience`), segment, variant, persona

**Shown to**:
The **Audiences** a **Block** or **Block group** is for. None ticked means everyone.
_Avoid_: visibility, condition

## Editing

**Page route**:
The outline of an **Item**'s **Blocks** beside the editor: their order, numbers and where new ones go.
_Avoid_: page overview, outline panel, minimap

**Compact**:
The admin's dense layout, a per-user choice: tighter headers, rows and tables everywhere; in the editor, fields as one sheet, **Blocks** folded with one open at a time, and no settings panel.
_Avoid_: power editing, focus mode

**Revision**:
A saved snapshot of an **Item**, its **Blocks** included, that can be compared and restored.
_Avoid_: version, history entry
