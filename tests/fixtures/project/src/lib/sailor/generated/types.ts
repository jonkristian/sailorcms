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
  og_image?: string;
  canonical_url?: string;
  noindex?: boolean;
  summary?: string;
  featured?: boolean;
  readingTime?: number;
  heroImage?: string;
  gallery?: string;
  tags?: Tag[];
  categories?: TopicGlobal[];
  section?: TopicGlobal;
  linkGroups?: { label?: string; pinned?: boolean; icon?: string; links?: { title?: string; href?: string }[] }[];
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
  meta_title?: string;
  meta_description?: string;
  og_title?: string;
  og_description?: string;
  og_image?: string;
  canonical_url?: string;
  noindex?: boolean;
  body?: string;
  cover?: string;
  tags?: Tag[];
  related?: Article[];
  steps?: { title?: string; parent_id?: string }[];
}

// Global Types
export interface SiteGlobal {
  id: string;
  created_at: Date;
  updated_at: Date;
  last_modified_by?: string;
  email?: string;
  maintenance?: boolean;
  logo?: string;
  socialLinks?: { title?: string; url?: string }[];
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
  og_image?: string;
  canonical_url?: string;
  noindex?: boolean;
  description?: string;
  image?: string;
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
  meta_title?: string;
  meta_description?: string;
  og_title?: string;
  og_description?: string;
  og_image?: string;
  canonical_url?: string;
  noindex?: boolean;
  answer?: string;
  featured?: boolean;
  tags?: Tag[];
  attachments?: string;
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
  meta_title?: string;
  meta_description?: string;
  og_title?: string;
  og_description?: string;
  og_image?: string;
  canonical_url?: string;
  noindex?: boolean;
  items?: { label?: string; url?: string; parent_id?: string }[];
}

// Block Types
export interface HeroBlock {
  blockType: 'hero';
  id: string;
  created_at: Date;
  updated_at: Date;
  title?: string;
  image?: string;
  ctaButtons?: { text?: string; url?: string }[];
}

export interface CardsBlock {
  blockType: 'cards';
  id: string;
  created_at: Date;
  updated_at: Date;
  heading?: string;
  picks?: Article[];
  cards?: { title?: string; image?: string; links?: { label?: string; url?: string }[] }[];
}

// Union Types
export type CollectionTypes = Article | Guide;

export type GlobalTypes = SiteGlobal | TopicGlobal | FaqGlobal | NavGlobal;

export type BlockTypes = HeroBlock | CardsBlock;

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
  original_name: string;
  mime_type: string;
  size: number;
  path: string;
  url?: string;
  original_path?: string | null;
  original_url?: string | null;
  // JSON ImageEdits; read with parseImageEdits().
  edits?: string | null;
  previous_copies?: string | null;
  width?: number;
  height?: number;
  alt_text?: string;
  alt?: string;
  description?: string;
  author: string;
  created_at: Date;
  updated_at: Date;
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
