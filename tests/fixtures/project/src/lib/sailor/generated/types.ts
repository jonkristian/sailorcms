// Auto-generated types for Sailor CMS — do not edit manually.
//
// Naming rule: row types (collection / global) are singular and derived
// from the slug — `posts` → `Post`, `categories` → `CategoryGlobal`. Block
// types preserve the slug since a block often contains many of the named
// thing — `features` → `FeaturesBlock` (one block listing many features).
// Globals are suffixed `Global` and blocks `Block` so cross-kind slug
// collisions can't happen and sailor's built-in `Settings` stays distinct.
// Set `typeName: '…'` on a template definition to override the auto-derived name.

// Collection Types
export interface Article {
  id: string;
  created_at: Date;
  updated_at: Date;
  title: string;
  slug: string;
  status: 'draft' | 'published' | 'private' | 'archived';
  author?: string;
  sort?: number;
  parent_id?: string;
  last_modified_by?: string;
  meta_title?: string;
  meta_description?: string;
  og_title?: string;
  og_description?: string;
  og_image?: FileValue | null;
  canonical_url?: string;
  noindex?: boolean;
  summary?: string;
  featured?: boolean;
  readingTime?: number;
  heroImage?: FileValue | null;
  gallery?: FileValue[];
  tags?: Tag[];
  categories?: TopicGlobal[];
  section?: TopicGlobal;
  guides?: Guide[];
  linkGroups?: { id: string; label?: string; pinned?: boolean; icon?: FileValue | null; links?: { id: string; title?: string; href?: string }[] }[];
}

export interface Guide {
  id: string;
  created_at: Date;
  updated_at: Date;
  title: string;
  slug: string;
  status: 'draft' | 'published' | 'private' | 'archived';
  author?: string;
  sort?: number;
  parent_id?: string;
  last_modified_by?: string;
  body?: string;
  cover?: FileValue | null;
  tags?: Tag[];
  related?: Article[];
  steps?: { id: string; title?: string; parent_id?: string }[];
}

// Global Types
export interface SiteGlobal {
  id: string;
  created_at: Date;
  updated_at: Date;
  last_modified_by?: string;
  email?: string;
  maintenance?: boolean;
  logo?: FileValue | null;
  socialLinks?: { id: string; title?: string; url?: string }[];
  footerColumns?: { id: string; heading?: string; icon?: FileValue | null; links?: { id: string; label?: string; url?: string }[] }[];
}

export interface TopicGlobal {
  id: string;
  created_at: Date;
  updated_at: Date;
  title: string;
  slug: string;
  status: 'draft' | 'published' | 'private' | 'archived';
  author?: string;
  sort?: number;
  parent_id?: TopicGlobal;
  last_modified_by?: string;
  meta_title?: string;
  meta_description?: string;
  og_title?: string;
  og_description?: string;
  og_image?: FileValue | null;
  canonical_url?: string;
  noindex?: boolean;
  description?: string;
  image?: FileValue | null;
  articles?: Article[];
}

export interface FaqGlobal {
  id: string;
  created_at: Date;
  updated_at: Date;
  title: string;
  slug: string;
  status: 'draft' | 'published' | 'private' | 'archived';
  author?: string;
  sort?: number;
  parent_id?: string;
  last_modified_by?: string;
  answer?: string;
  featured?: boolean;
  tags?: Tag[];
  attachments?: FileValue[];
  relatedTopics?: TopicGlobal[];
}

export interface NavGlobal {
  id: string;
  created_at: Date;
  updated_at: Date;
  title: string;
  slug: string;
  status: 'draft' | 'published' | 'private' | 'archived';
  author?: string;
  sort?: number;
  parent_id?: string;
  last_modified_by?: string;
  items?: { id: string; label?: string; url?: string; parent_id?: string }[];
}

// Block Types
export interface HeroBlock {
  blockType: 'hero';
  id: string;
  collection_id: string;
  group_id?: string | null;
  created_at: Date;
  updated_at: Date;
  title?: string;
  sort: number;
  anchor?: string;
  audiences?: string;
  image?: FileValue | null;
  ctaButtons?: { id: string; text?: string; url?: string }[];
}

export interface CardsBlock {
  blockType: 'cards';
  id: string;
  collection_id: string;
  group_id?: string | null;
  created_at: Date;
  updated_at: Date;
  title?: string;
  sort: number;
  anchor?: string;
  audiences?: string;
  heading?: string;
  picks?: Article[];
  cards?: { id: string; title?: string; image?: FileValue | null; links?: { id: string; label?: string; url?: string }[] }[];
}

// Union Types
export type CollectionTypes = Article | Guide;

export type GlobalTypes = SiteGlobal | TopicGlobal | FaqGlobal | NavGlobal;

export type BlockTypes = HeroBlock | CardsBlock;

// Slug Maps
export interface CollectionMap {
  'articles': Article;
  'guides': Guide;
}

export interface GlobalMap {
  'site': SiteGlobal;
  'topics': TopicGlobal;
  'faq': FaqGlobal;
  'nav': NavGlobal;
}

export interface BlockMap {
  'hero': HeroBlock;
  'cards': CardsBlock;
}

/** Globals with one entry (`dataType: 'flat'`): `getGlobals` returns the entry itself. */
export type FlatGlobalSlug = 'site';

/** A file field: its id, or the file itself when loaded with `loadFullFileObjects`. */
export type FileValue = string | File;

/** A block group's settings (`blocks.groups` in settings.ts), as its node carries them. */
export interface BlockGroupSettings {
  anchor?: string | null;
  audiences?: string | null;
  layout?: 'stack' | 'grid' | null;
}

// Core Table Types
export interface User {
  id: string;
  email: string;
  name?: string;
  password_hash: string;
  role: string;
  avatar?: string;
  image?: string;
  email_verified: boolean;
  status: string;
  last_login?: Date;
  // JSON-stringified preferences blob (date_format, locale, etc.).
  // Written by sailor-hooks; consumers read via JSON.parse.
  preferences?: string | null;
  created_at: Date;
  updated_at: Date;
}

export interface File {
  id: string;
  name: string;
  mime_type: string;
  size: number | null;
  path: string;
  url: string;
  hash: string | null;
  // Image pixel size as stored, orientation applied; null for other files.
  width: number | null;
  height: number | null;
  original_path: string | null;
  original_url: string | null;
  // JSON ImageEdits; read with parseImageEdits().
  edits: string | null;
  // JSON [{ path, url }] of replaced edited copies, kept until purge.
  previous_copies: string | null;
  alt: string | null;
  title: string | null;
  description: string | null;
  author: string | null;
  created_at: Date;
  updated_at: Date;
  deleted_at: Date | null;
  deleted_by: string | null;
}

export interface Tag {
  id: string;
  name: string;
  slug: string;
  color?: string;
  created_at: Date;
  updated_at: Date;
}

export interface Settings {
  key: string;
  value: string;
  description?: string;
  category: string;
  source: string;
  created_at: Date;
  updated_at: Date;
}

// Collection Definition Types
export interface CollectionDefinition {
  slug: string;
  name: { singular: string; plural: string };
  name_plural: string;
  description?: string;
  icon?: string;
  order?: number;
  /** Override the generated TS interface name (defaults to `singular(slug)` PascalCased). */
  typeName?: string;
  fields: Record<string, any>;
  options?: Record<string, any>;
}

export interface GlobalDefinition {
  slug: string;
  name: { singular: string; plural: string };
  description?: string;
  icon?: string;
  order?: number;
  /** Override the generated TS interface name (defaults to `singular(slug)` PascalCased + `Global` suffix). */
  typeName?: string;
  data_type?: string;
  fields: Record<string, any>;
  options?: Record<string, any>;
}
