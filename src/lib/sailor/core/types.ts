// Core type definitions for Sailor CMS
// This file contains all shared type definitions used across collections, blocks, and globals

import type { TemplateHooks } from './hooks/template-hooks';

// Polymorphic user reference type - can be ID string or populated user object
export type UserReference =
  | string
  | {
      id: string;
      name: string | null;
      email: string | null;
    };

export type FieldType =
  | 'string'
  | 'text'
  | 'textarea'
  | 'wysiwyg'
  | 'number'
  | 'boolean'
  | 'date'
  | 'email'
  | 'link'
  | 'select'
  | 'color'
  | 'relation'
  | 'reverse'
  | 'array'
  | 'object'
  | 'file'
  | 'tags';

/**
 * Base TypeScript type emitted for each field type by the schema generator
 * (`cli/tools/db-generate.js` → `getTypeScriptType`). Keep this as the single
 * source of truth so the generator can't drift from the `FieldType` union —
 * `Record<FieldType, string>` makes a missing mapping a compile error.
 *
 * Context-dependent types (`select`/`radio` literal unions, `array` item types,
 * `object` property shapes) are refined by the generator using the field
 * definition; the value here is the fallback when no context is available.
 */
export const FIELD_TS_TYPES: Record<FieldType, string> = {
  string: 'string',
  text: 'string',
  textarea: 'string',
  wysiwyg: 'string',
  number: 'number',
  boolean: 'boolean',
  date: 'Date',
  email: 'string',
  link: 'string',
  select: 'string',
  color: 'string',
  relation: 'string',
  // Populated only when relations are requested, hence the optional array.
  reverse: 'any[]',
  array: 'any[]',
  object: 'Record<string, any>',
  file: 'string',
  tags: 'Tag[]'
};

/** One step in a breadcrumb trail. */
export interface BreadcrumbItem {
  label: string;
  url: string;
  isActive?: boolean;
  isCurrent?: boolean;
}

/**
 * Standard pagination interface used across the CMS
 */
export interface Pagination {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export type RelationType = 'one-to-one' | 'one-to-many' | 'many-to-many';

export interface FieldDefinition {
  type?: FieldType;
  title?: string;
  label?: string; // Field label displayed in the UI
  description?: string;
  required?: boolean;
  unique?: boolean;
  default?: any;
  core?: boolean; // Indicates this is a core field
  // For overriding properties of core fields
  override?: Partial<Omit<FieldDefinition, 'override'>>;
  // For select fields
  options?: Array<{ label: string; value: string }>;
  // For relation fields
  relation?: {
    type: RelationType;
    targetCollection?: string;
    targetGlobal?: string;
    foreignKey?: string;
    through?: string; // For many-to-many relationships
    /**
     * Offer this relation as a filter on the admin list (default: true for
     * many-to-many). Self-referential relations are excluded regardless —
     * they are per-item curation, not a taxonomy to filter by.
     */
    filterable?: boolean;
  };
  /**
   * For `reverse` fields — a read of an existing relation from the side that
   * does not declare it.
   *
   * A `reverse` field never emits a column and never generates a junction
   * table. It resolves to the junction the forward side already created and
   * reads it from the other end, so there is only ever one edge set. Declaring
   * the same relation from both sides instead would produce two junctions that
   * drift the first time someone edits the side you did not treat as canonical.
   *
   * `from*` + `field` name exactly one forward relation, which is what makes
   * resolution deterministic and checkable at generate time — a slug alone is
   * ambiguous when an entity declares two relations at the same target.
   */
  reverse?: {
    fromCollection?: string;
    fromGlobal?: string;
    fromBlock?: string;
    /** The many-to-many field on that entity which points back here. */
    field: string;
    /**
     * Cap how many edges are read. Ignored when the field is editable: the
     * editor submits what it was given, and the writer treats anything missing
     * from that list as a detach, so a truncated read would delete the rest on
     * the first save.
     */
    limit?: number;
    /**
     * Allow attaching, detaching and reordering from this side (default: true).
     *
     * Writes go to the junction the forward side owns — there is still one edge
     * set. Ordering is written to `inverse_sort`, which is this side's own
     * sequence; the owner's `sort` is left alone, since it means something
     * different.
     */
    editable?: boolean;
  };
  // For array fields - OR for file fields (preferred for file fields going forward)
  items?:
    | FieldDefinition
    | {
        accept?: string; // MIME types or file extensions
        maxSize?: number; // Max file size in bytes
        multiple?: boolean; // Allow multiple file selection
        fileType?: 'image' | 'document' | 'all'; // Type of files to accept
        /**
         * Let editors crop each picked image for this use only, without
         * changing the file. `true` for a free crop; `{ aspectRatio }` locks
         * it to the shape the layout renders, e.g. `21 / 9`.
         */
        crop?: boolean | { aspectRatio: number };
      };
  nestable?: boolean; // Enable parent-child relationships for array items
  // For object fields
  properties?: Record<string, FieldDefinition>;
  // For file fields (legacy - use items: instead)
  file?: {
    accept?: string; // MIME types or file extensions
    maxSize?: number; // Max file size in bytes
    multiple?: boolean; // Allow multiple file selection
    fileType?: 'image' | 'document' | 'all'; // Type of files to accept
  };
  // UI layout and behavior
  position?: 'sidebar' | 'main' | 'header' | 'footer';
  width?: 'full' | 'half' | 'third' | 'quarter';
  order?: number;
  expandable?: boolean;
  collapsible?: boolean;
  placeholder?: string;
  showLabel?: boolean;
  hidden?: boolean; // Hide field from UI but still include in form data
  showInTable?: boolean; // Show this field as a column in table views
  readonly?: boolean; // Make this specific field readonly (overrides global readonly for this field)
  /**
   * On-page editing: whether the block badge offers this field when the page
   * doesn't show it. Defaults to true; turn it off for fields that are rarely
   * edited on the page, like URLs.
   */
  offer?: boolean;
  /**
   * `string` and `text` only: formatting allowed inside the one line, like an
   * accent word in a heading. Stored as inline HTML (`Hva vi <em>gjør</em>`),
   * with no paragraph around it; render it with `{@html}`.
   */
  marks?: Array<'bold' | 'italic' | 'underline'>;
  /**
   * `wysiwyg` only — what the Enter key does.
   *
   * `'paragraph'` (default) starts a new paragraph, with Shift+Enter for a line
   * break. `'break'` swaps them, for content that is one block of lines rather
   * than prose — an address or a specification list, where a paragraph per line
   * carries the wrong meaning and spacing.
   */
  enterKey?: 'paragraph' | 'break';
}

/**
 * Core fields that are automatically added by the generator to collections and globals.
 *
 * These fields are essential for most CMS functionality:
 * - `title`: Required for displaying entries in lists and overviews
 * - `slug`: Essential for pretty URLs, SEO, and frontend routing
 * - `status`: Critical for draft/published workflows and frontend visibility
 * - `sort`: Manual ordering for drag-and-drop reordering in admin interface
 * - Templates can override core field properties by defining them in their fields object
 * - Flat globals (dataType = 'flat') skip core fields automatically
 *
 * @example
 * // This collection automatically gets title, slug, and status fields
 * export const pagesCollection: CollectionDefinition = {
 *   fields: {
 *     // title: string (auto-added, required)
 *     // slug: string (auto-added, required, unique)
 *     // status: enum (auto-added, 'draft' | 'published' | 'archived')
 *     excerpt: { type: 'textarea', title: 'Excerpt' }
 *   }
 * };
 *
 * @example
 * // Override core field properties
 * export const productsCollection: CollectionDefinition = {
 *   fields: {
 *     title: { type: 'string', title: 'Product Name', required: true },
 *     slug: { type: 'string', title: 'URL Slug', required: true, unique: true },
 *     status: { type: 'select', options: [{ label: 'Draft', value: 'draft' }], required: true },
 *     price: { type: 'number', required: true }
 *   }
 * };
 */
export const CORE_FIELDS = {
  title: {
    type: 'string' as const,
    title: 'Title',
    required: true,
    core: true
  },
  slug: {
    type: 'string' as const,
    title: 'Slug',
    required: true,
    unique: true,
    core: true
  },
  status: {
    type: 'select' as const,
    title: 'Status',
    options: [
      { label: 'Draft', value: 'draft' },
      { label: 'Published', value: 'published' },
      { label: 'Private', value: 'private' },
      { label: 'Archived', value: 'archived' }
    ],
    required: true,
    core: true
  },
  author: {
    type: 'string' as const,
    title: 'Author',
    required: false,
    core: true,
    description: 'Content creator (user ID)',
    hidden: true // Hide from UI since it's auto-populated
  },
  sort: {
    type: 'number' as const,
    title: 'Sort Order',
    required: false, // Auto-assigned, so not required from user
    default: 0,
    core: true,
    hidden: true // Hide from UI since it's auto-assigned
  },
  parent_id: {
    type: 'string' as const,
    title: 'Parent ID',
    required: false,
    core: true,
    description: 'Parent item for nested relationships',
    hidden: true // Hide from UI since it's handled via drag-and-drop
  },
  last_modified_by: {
    type: 'string' as const,
    title: 'Last Modified By',
    required: false,
    core: true,
    hidden: true
  }
} as const;

/**
 * Core fields that are automatically added to blocks.
 * Blocks have a simpler set of core fields since they're content components within collections.
 */
export const BLOCK_CORE_FIELDS = {
  title: {
    type: 'string' as const,
    title: 'Title',
    required: false, // Not all blocks need titles
    core: true
  },
  sort: {
    type: 'number' as const,
    title: 'Sort Order',
    required: true,
    default: 0,
    core: true
  },
  anchor: {
    type: 'string' as const,
    title: 'Anchor',
    required: false,
    core: true,
    description: 'The id a link can jump to (#anchor), set from the block settings',
    hidden: true
  },
  audiences: {
    type: 'string' as const,
    title: 'Shown to',
    required: false,
    core: true,
    description: 'The audiences the block is shown to, set from the block settings',
    hidden: true
  }
} as const;

/**
 * SEO fields that are automatically added when seo: true is set in collection options.
 *
 * These fields provide comprehensive SEO optimization for collections:
 * - `meta_title`: Custom title for search engines (falls back to title if empty)
 * - `meta_description`: Meta description for search results and social sharing
 * - `og_title`: Open Graph title for social media sharing
 * - `og_description`: Open Graph description for social media
 * - `og_image`: Image for social media sharing and Open Graph
 * - `canonical_url`: Override canonical URL for this page
 * - `noindex`: Prevent search engines from indexing this page
 *
 * @example
 * // Collection with SEO fields automatically added
 * export const pagesCollection: CollectionDefinition = {
 *   options: {
 *     seo: true // Adds all SEO_FIELDS automatically
 *   },
 *   fields: {
 *     // meta_title, meta_description, og_title, etc. auto-added
 *     content: { type: 'wysiwyg' }
 *   }
 * };
 */
export const SEO_FIELDS = {
  meta_title: {
    type: 'string' as const,
    label: 'Meta Title',
    description: 'Custom title for search engines. If empty, the page title will be used.',
    placeholder: 'Custom title for search engines',
    position: 'sidebar' as const,
    order: 100
  },
  meta_description: {
    type: 'textarea' as const,
    label: 'Meta Description',
    description: 'Description shown in search results. Recommended: 150-160 characters.',
    placeholder: 'Brief description for search engines and social media',
    position: 'sidebar' as const,
    order: 101
  },
  og_title: {
    type: 'string' as const,
    label: 'Social Media Title',
    description: 'Title for social media sharing. If empty, meta title or page title will be used.',
    placeholder: 'Title for social media sharing',
    position: 'sidebar' as const,
    order: 102
  },
  og_description: {
    type: 'textarea' as const,
    label: 'Social Media Description',
    description: 'Description for social media sharing. If empty, meta description will be used.',
    placeholder: 'Description for social media sharing',
    position: 'sidebar' as const,
    order: 103
  },
  og_image: {
    type: 'file' as const,
    label: 'Social Media Image',
    description: 'Image for social media sharing. Recommended: 1200x630px.',
    file: {
      accept: 'image/*',
      multiple: false,
      fileType: 'image' as const
    },
    position: 'sidebar' as const,
    order: 104
  },
  canonical_url: {
    type: 'string' as const,
    label: 'Canonical URL',
    description: 'Override the canonical URL for this page. Leave empty to use default.',
    placeholder: 'https://example.com/canonical-path',
    position: 'sidebar' as const,
    order: 105
  },
  noindex: {
    type: 'boolean' as const,
    label: 'Hide from Search Engines',
    description: 'Prevent search engines from indexing this page.',
    default: false,
    position: 'sidebar' as const,
    order: 106
  }
} as const;

/**
 * Access control for a collection or global as a whole. Gates the public
 * read utilities (`getCollections` / `getGlobals`); admin (`/sailor/*`)
 * bypasses naturally because admin routes don't go through these utilities.
 *
 * Object form is the extension point — each key is an independent restriction
 * axis, ANDed together. The string shortcuts cover the common cases.
 *
 * @example
 *   access: 'public'                     // (default) anyone, no user required
 *   access: 'authenticated'              // any logged-in user
 *   access: { roles: ['admin', 'editor'] } // user.role must be in the list
 */
export type AccessRule = 'public' | 'authenticated' | AccessObject;

export type AccessObject = {
  /** user.role must be one of these — implies authenticated */
  roles?: string[];
};

// Collection definition type
export type CollectionDefinition = {
  name: {
    singular: string;
    plural: string;
  };
  slug: string;
  description: string;
  icon?: string; // Optional icon identifier for the collection
  /**
   * Access control for the public read utilities. Defaults to 'public'.
   * See {@link AccessRule}.
   */
  access?: AccessRule;
  /**
   * Opt this collection into content translation.
   *
   * When `true`, the generator emits a `<slug>_locales` sibling table holding
   * per-locale editable content; the main table holds only item identity. All
   * editable fields (text, files, relations, tags, blocks) become per-locale,
   * and editors translate via the locale switcher on the edit page.
   *
   * Requires `content.i18n.locales` configured in `settings.ts`. Default `false`.
   * Adding this flag to an existing collection triggers a one-shot data
   * migration on the next `db:update` (CLI prompt confirms).
   */
  localized?: boolean;
  fields: Record<string, FieldDefinition>;
  /**
   * Template lifecycle hooks. Fire after the corresponding write commits;
   * see {@link TemplateHooks} for the contract (after-only in v1, depth-
   * guarded, never throws — failure is logged + dev-mode console.warn'd).
   * Killer cases: submission-form mail notifications, external search
   * reindex, CDN cache invalidation, webhook fan-out.
   */
  hooks?: TemplateHooks;
  options?: {
    titleField?: string; // Field to use as title for display
    seo?: boolean; // Automatically add SEO fields to this collection
    blocks?: boolean; // Enable/disable blocks functionality for this collection
    basePath?: string; // Base URL path for preview links and getCollections().url (e.g., '/articles/')
    sortable?: boolean; // Enable/disable drag-and-drop reordering
    nestable?: boolean; // Enable/disable hierarchical parent-child relationships
    searchable?: boolean; // Include in frontend search() utility
    revisions?: boolean | { keep: number }; // Revisions per item: on by default (50 kept); false turns them off
    homepage?: boolean; // Offer a "Home page" switch in the editor (see content.home)
  };
};

// Block definition type
export type BlockDefinition = {
  name: string;
  slug: string;
  description: string;
  /** Lucide icon name (PascalCase), shown in the block picker and page route. */
  icon?: string;
  /** Groups block types in the block picker, e.g. 'Text', 'Media', 'Layout'. */
  category?: string;
  fields: Record<string, FieldDefinition>;
  options?: {
    titleField?: string; // Field to use as title for display
  };
};

// Global data type definition
export type GlobalDataType = 'flat' | 'repeatable' | 'relational';

// Global definition type
export type GlobalDefinition = {
  name: {
    singular: string;
    plural: string;
  };
  slug: string;
  description: string;
  fields: Record<string, FieldDefinition>;
  icon?: string; // Optional icon identifier for the global
  dataType: GlobalDataType; // 'flat' for single records, 'repeatable' for multiple flat records, 'relational' for complex relations
  /**
   * Access control for the public read utilities. Defaults to 'public'.
   * See {@link AccessRule}.
   */
  access?: AccessRule;
  /**
   * Opt this global into content translation. Same semantics as
   * `CollectionDefinition.localized`:
   *
   *   - Flat globals (site settings, footer) → one main row holding identity,
   *     N `_locales` rows holding per-locale content. Editor switches locale,
   *     edits the per-locale field set.
   *   - Repeatable globals (categories, menus) → main row per item like
   *     collections; each item gets `_locales` rows per language. Editor sees
   *     a list, opens an item, switches locale on the edit page.
   *
   * Requires `content.i18n.locales` configured in `settings.ts`. Default `false`.
   * Adding to an existing global with data triggers the Phase 1c migration
   * detector — back up first.
   */
  localized?: boolean;
  /**
   * Template lifecycle hooks. Fire after the corresponding write commits;
   * see {@link TemplateHooks} for the contract. Same shape as
   * {@link CollectionDefinition.hooks} — also fires from `createGlobalItem`
   * for public-endpoint inserts (form submissions).
   */
  hooks?: TemplateHooks;
  // Data behavior options
  options?: {
    sortable?: boolean; // enable manual sorting in UI
    nestable?: boolean; // enable parent-child relationships (repeatable only)
    inline?: boolean; // edit inline vs navigate to separate pages (repeatable only)
    /**
     * Repeatable only. `'table'` renders the column-and-filter table instead of
     * the nested tree or the inline editor, and takes precedence over both.
     * The table still drags to reorder and to reparent when `nestable` is set,
     * so a hierarchy stays editable with the columns visible.
     */
    view?: 'list' | 'table';
    titleField?: string; // Field to use as title for display
    readonly?: boolean; // make items read-only (hide create/edit UI)
    defaultView?: 'edit' | 'read'; // 'read' opens existing items in a read-only view with an Edit toggle (good for submissions); new items always start in edit mode
    defaultSort?: { field: string; direction: 'asc' | 'desc' }; // default sort order
    searchable?: boolean; // Include in frontend search() utility
    revisions?: boolean | { keep: number }; // Revisions per item: off unless set; true keeps 50
    /**
     * Repeatable only. Where the items live on the site, e.g. `'/products/'`:
     * the base path, the parents' slugs, then the item's slug. Gives the items
     * a `.url`, a preview link, sitemap entries and redirects when they move.
     * Without it a global's items have no URL.
     */
    basePath?: string;
    seo?: boolean; // Repeatable only. Adds the SEO fields, as for collections
  };
};
