import { sqliteTable, text, integer, index, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { relations } from 'drizzle-orm';
import { sql } from 'drizzle-orm';

// Core tables and relations
// Core tables generated using clean factory function
// The actual table definitions are created with provider-specific functions

export const users = sqliteTable(
  'users',
  {
    id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
    email: text('email').notNull().unique(),
    name: text('name'),
    email_verified: integer('email_verified').default(0),
    image: text('image'),
    role: text('role'),
    banned: integer('banned').default(0),
    ban_reason: text('ban_reason'),
    ban_expires: integer('ban_expires', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
    preferences: text('preferences'),
    created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
    updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
  },
  (table) => [
    index('users_email_idx').on(table.email),
    index('users_role_idx').on(table.role)
  ]
);

export const collectionTypes = sqliteTable('collection_types', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  name_singular: text('name_singular').notNull(),
  name_plural: text('name_plural').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description'),
  icon: text('icon'),
  options: text('options'),
  sort: integer('sort').notNull().default(0),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
});

export const blockTypes = sqliteTable('block_types', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description'),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
});

export const globalTypes = sqliteTable('global_types', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  name_singular: text('name_singular').notNull(),
  name_plural: text('name_plural').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description'),
  icon: text('icon'),
  data_type: text('data_type').notNull(),
  options: text('options'),
  sort: integer('sort').notNull().default(0),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
});

export const settings = sqliteTable('settings', {
  key: text('key').primaryKey().notNull(),
  value: text('value').notNull(),
  description: text('description'),
  category: text('category').notNull(),
  source: text('source').notNull().default("user"),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
});

export const files = sqliteTable(
  'files',
  {
    id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
    name: text('name').notNull(),
    mime_type: text('mime_type').notNull(),
    size: integer('size'),
    path: text('path').notNull(),
    url: text('url').notNull(),
    hash: text('hash'),
    // Pixel size of an image as stored (after any edit), EXIF orientation applied.
    width: integer('width'),
    height: integer('height'),
    // Set once the image has been edited: `path`/`url` then point at the
    // rendered copy, these at the untouched upload that edits re-render from.
    original_path: text('original_path'),
    original_url: text('original_url'),
    // JSON ImageEdits (crop, rotate, flip, focus); see core/files/image-edits.ts.
    edits: text('edits'),
    // JSON [{ path, url }] of rendered copies replaced by later edits. Kept
    // so URLs already copied out (rich text, shares) keep working; removed
    // when the file is purged.
    previous_copies: text('previous_copies'),
    alt: text('alt'),
    title: text('title'),
    description: text('description'),
    author: text('author'),
    created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
    updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
    deleted_at: integer('deleted_at', { mode: 'timestamp' }),
    deleted_by: text('deleted_by')
  },
  (table) => [
    index('files_name_idx').on(table.name),
    index('files_mime_type_idx').on(table.mime_type),
    index('files_created_at_idx').on(table.created_at),
    index('files_hash_idx').on(table.hash)
  ]
);

export const tags = sqliteTable(
  'tags',
  {
    id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    scope: text('scope'),
    created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
    updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
    deleted_at: integer('deleted_at', { mode: 'timestamp' }),
    deleted_by: text('deleted_by')
  },
  (table) => [
    index('tags_name_idx').on(table.name),
    index('tags_slug_idx').on(table.slug),
    index('tags_scope_idx').on(table.scope),
    uniqueIndex('tags_name_scope_unique_idx').on(table.name, table.scope)
  ]
);

export const taggables = sqliteTable(
  'taggables',
  {
    id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
    tag_id: text('tag_id').notNull(),
    taggable_type: text('taggable_type').notNull(),
    taggable_id: text('taggable_id').notNull(),
    created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
  },
  (table) => [
    index('taggables_tag_id_idx').on(table.tag_id),
    index('taggables_taggable_type_idx').on(table.taggable_type),
    index('taggables_taggable_id_idx').on(table.taggable_id),
    index('taggables_composite_idx').on(table.taggable_type, table.taggable_id),
    index('taggables_unique_idx').on(table.tag_id, table.taggable_type, table.taggable_id)
  ]
);

export const searchIndex = sqliteTable(
  'search_index',
  {
    id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
    entity_type: text('entity_type').notNull(),
    entity_name: text('entity_name').notNull(),
    entity_id: text('entity_id').notNull(),
    locale: text('locale'),
    title: text('title'),
    searchable_text: text('searchable_text').notNull(),
    status: text('status'),
    updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
  },
  (table) => [
    uniqueIndex('search_index_entity_unique_idx').on(table.entity_type, table.entity_name, table.entity_id, table.locale),
    index('search_index_entity_idx').on(table.entity_type, table.entity_name),
    index('search_index_locale_idx').on(table.locale),
    index('search_index_status_updated_idx').on(table.status, table.updated_at)
  ]
);

export const accounts = sqliteTable(
  'accounts',
  {
    id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
    user_id: text('user_id').notNull(),
    account_id: text('account_id').notNull(),
    provider_id: text('provider_id').notNull(),
    // better-auth >=1.7 scopes account identity by issuer rather than by
    // provider_id alone: 'local:credential' for password accounts,
    // 'local:oauth:<providerId>' for social ones (a real OIDC provider can
    // supply its own). Nullable at the DB level so the column can be added to
    // a populated table — better-auth always writes it on new rows, and
    // `npx sailor db:repair-accounts` backfills pre-1.7 ones. Inert on 1.6.
    issuer: text('issuer'),
    access_token: text('access_token'),
    refresh_token: text('refresh_token'),
    id_token: text('id_token'),
    access_token_expires_at: integer('access_token_expires_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
    refresh_token_expires_at: integer('refresh_token_expires_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
    scope: text('scope'),
    password: text('password'),
    created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
    updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
  },
  (table) => [
    // Mirrors better-auth's own account index. NULL issuers (pre-backfill)
    // count as distinct in SQLite/Postgres, so this builds cleanly on a
    // populated table; the backfill is what can surface real duplicates,
    // which is why db:repair-accounts checks for them before writing.
    uniqueIndex('accounts_issuer_account_id_idx').on(table.issuer, table.account_id),
    index('accounts_user_id_idx').on(table.user_id)
  ]
);

export const sessions = sqliteTable('sessions', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  user_id: text('user_id').notNull(),
  token: text('token').notNull(),
  expires_at: text('expires_at').notNull(),
  ip_address: text('ip_address'),
  user_agent: text('user_agent'),
  impersonated_by: text('impersonated_by'),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
});

export const verifications = sqliteTable('verifications', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expires_at: text('expires_at').notNull(),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
});

export const mailEvents = sqliteTable(
  'mail_events',
  {
    id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
    created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
    // updated_at is nullable so an existing-data ALTER TABLE migration doesn't
    // trip SQLite's "NOT NULL with NULL default" rule when adding the column.
    // Application code stamps it on every write, so reads can rely on it.
    updated_at: integer('updated_at', { mode: 'timestamp' }),
    driver: text('driver').notNull(),
    to_address: text('to_address').notNull(),
    subject: text('subject').notNull(),
    body_text: text('body_text'),
    body_html: text('body_html'),
    status: text('status').notNull(),
    message_id: text('message_id'),
    error_message: text('error_message'),
    // Nullable + default 1 so backfilling existing rows on ALTER TABLE succeeds.
    // Reads use attempts ?? 1 since the application always sets it on insert.
    attempts: integer('attempts').default(1),
    user_id: text('user_id')
  },
  (table) => [
    index('mail_events_status_idx').on(table.status, table.created_at),
    index('mail_events_to_idx').on(table.to_address),
    index('mail_events_created_at_idx').on(table.created_at)
  ]
);

export const revisions = sqliteTable(
  'revisions',
  {
    id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
    entity_type: text('entity_type').notNull(),
    entity_id: text('entity_id').notNull(),
    data: text('data').notNull(),
    created_by: text('created_by'),
    // The access token the change came through (MCP), null for admin saves
    token_id: text('token_id'),
    created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
  },
  (table) => [
    index('revisions_entity_idx').on(table.entity_type, table.entity_id, table.created_at),
    index('revisions_created_at_idx').on(table.created_at)
  ]
);

export const apiTokens = sqliteTable(
  'api_tokens',
  {
    id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
    user_id: text('user_id').notNull(),
    name: text('name').notNull(),
    token_hash: text('token_hash').notNull(),
    prefix: text('prefix').notNull(),
    scopes: text('scopes').notNull(),
    last_used_at: integer('last_used_at', { mode: 'timestamp' }),
    expires_at: integer('expires_at', { mode: 'timestamp' }),
    created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
  },
  (table) => [
    uniqueIndex('api_tokens_hash_idx').on(table.token_hash),
    index('api_tokens_user_idx').on(table.user_id)
  ]
);

export const redirects = sqliteTable(
  'redirects',
  {
    id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
    from_path: text('from_path').notNull(),
    to_path: text('to_path').notNull(),
    status_code: integer('status_code').notNull().default(301),
    is_active: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    source: text('source').notNull().default("manual"),
    hit_count: integer('hit_count').notNull().default(0),
    last_hit_at: integer('last_hit_at', { mode: 'timestamp' }),
    created_by: text('created_by'),
    created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
    updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
  },
  (table) => [
    uniqueIndex('redirects_from_path_idx').on(table.from_path),
    index('redirects_to_path_idx').on(table.to_path)
  ]
);

export const brokenLinks = sqliteTable(
  'broken_links',
  {
    id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
    path: text('path').notNull(),
    hit_count: integer('hit_count').notNull().default(1),
    referrer: text('referrer'),
    ignored: integer('ignored', { mode: 'boolean' }).notNull().default(false),
    suggestion: text('suggestion'),
    suggested_at: integer('suggested_at', { mode: 'timestamp' }),
    first_seen_at: integer('first_seen_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
    last_seen_at: integer('last_seen_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
  },
  (table) => [
    uniqueIndex('broken_links_path_idx').on(table.path),
    index('broken_links_hits_idx').on(table.hit_count)
  ]
);

export const blockGroups = sqliteTable(
  'block_groups',
  {
    id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
    collection_id: text('collection_id').notNull(),
    sort: integer('sort').notNull().default(0),
    anchor: text('anchor'),
    audiences: text('audiences'),
    layout: text('layout'),
    created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
    updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
    deleted_at: integer('deleted_at', { mode: 'timestamp' }),
    deleted_by: text('deleted_by')
  },
  (table) => [
    index('block_groups_collection_id_idx').on(table.collection_id)
  ]
);

export const usersRelations = relations(users, ({ many }) => ({
  accounts: many(accounts),
  sessions: many(sessions),
  apiTokens: many(apiTokens)
}));

export const apiTokensRelations = relations(apiTokens, ({ one }) => ({
  user: one(users, {
    fields: [apiTokens.user_id],
    references: [users.id]
  })
}));

export const accountsRelations = relations(accounts, ({ one }) => ({
  user: one(users, {
    fields: [accounts.user_id],
    references: [users.id]
  })
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, {
    fields: [sessions.user_id],
    references: [users.id]
  }),
  impersonatedBy: one(users, {
    fields: [sessions.impersonated_by],
    references: [users.id]
  })
}));

export const collectionTypesRelations = relations(collectionTypes, ({ many }) => ({
  blocks: many(blockTypes)
}));

export const blockTypesRelations = relations(blockTypes, ({ one }) => ({
  collectionType: one(collectionTypes, {
    fields: [blockTypes.id],
    references: [collectionTypes.id]
  })
}));

export const tagsRelations = relations(tags, ({ many }) => ({
  taggables: many(taggables)
}));

export const taggablesRelations = relations(taggables, ({ one }) => ({
  tag: one(tags, {
    fields: [taggables.tag_id],
    references: [tags.id]
  })
}));

export const filesRelations = relations(files, ({ many }) => ({
  taggables: many(taggables)
}));

export const revisionsRelations = relations(revisions, ({ one }) => ({
  createdBy: one(users, {
    fields: [revisions.created_by],
    references: [users.id]
  })
}));

// Generated entity tables
export const global_site = sqliteTable('global_site', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  deleted_at: integer('deleted_at', { mode: 'timestamp' }),
  deleted_by: text('deleted_by'),
  last_modified_by: text('last_modified_by'),
  email: text('email'),
  maintenance: integer('maintenance', { mode: 'boolean' })
});
export const global_site_logo = sqliteTable('global_site_logo', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  parent_id: text('parent_id'),
  parent_type: text('parent_type').notNull(),
  file_id: text('file_id').notNull(),
  sort: integer('sort').notNull().default(0),
  alt_override: text('alt_override'),
  crop: text('crop'),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
});
export const global_site_social_links = sqliteTable('global_site_social_links', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  global_id: text('global_id').notNull(),
  sort: integer('sort').notNull().default(0),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  title: text('title'),
  url: text('url'),
  parent_id: text('parent_id')
});
export const global_site_footer_columns = sqliteTable('global_site_footer_columns', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  global_id: text('global_id').notNull(),
  sort: integer('sort').notNull().default(0),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  heading: text('heading'),
  parent_id: text('parent_id')
});
export const global_site_footer_columns_icon = sqliteTable('global_site_footer_columns_icon', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  parent_id: text('parent_id'),
  parent_type: text('parent_type').notNull(),
  file_id: text('file_id').notNull(),
  sort: integer('sort').notNull().default(0),
  alt_override: text('alt_override'),
  crop: text('crop'),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
});
export const global_site_footer_columns_links = sqliteTable('global_site_footer_columns_links', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  parent_id: text('parent_id'),
  sort: integer('sort').notNull().default(0),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  label: text('label'),
  url: text('url')
});
export const global_topics = sqliteTable('global_topics', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  deleted_at: integer('deleted_at', { mode: 'timestamp' }),
  deleted_by: text('deleted_by'),
  title: text('title').notNull(),
  slug: text('slug').unique(),
  status: text('status').notNull(),
  author: text('author'),
  sort: integer('sort').notNull().default(0),
  parent_id: text('parent_id'),
  last_modified_by: text('last_modified_by'),
  meta_title: text('meta_title'),
  meta_description: text('meta_description'),
  og_title: text('og_title'),
  og_description: text('og_description'),
  canonical_url: text('canonical_url'),
  noindex: integer('noindex', { mode: 'boolean' }).default(false),
  description: text('description')
});
export const global_topics_image = sqliteTable('global_topics_image', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  parent_id: text('parent_id'),
  parent_type: text('parent_type').notNull(),
  file_id: text('file_id').notNull(),
  sort: integer('sort').notNull().default(0),
  alt_override: text('alt_override'),
  crop: text('crop'),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
});
export const global_topics_og_image = sqliteTable('global_topics_og_image', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  parent_id: text('parent_id'),
  parent_type: text('parent_type').notNull(),
  file_id: text('file_id').notNull(),
  sort: integer('sort').notNull().default(0),
  alt_override: text('alt_override'),
  crop: text('crop'),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
});
export const global_faq = sqliteTable('global_faq', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  deleted_at: integer('deleted_at', { mode: 'timestamp' }),
  deleted_by: text('deleted_by')
});
export const global_faq_locales = sqliteTable('global_faq_locales', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  faq_id: text('faq_id').notNull().references(() => global_faq.id),
  locale: text('locale').notNull(),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  last_modified_by: text('last_modified_by'),
  title: text('title').notNull(),
  slug: text('slug').notNull(),
  status: text('status').notNull(),
  author: text('author'),
  sort: integer('sort').notNull().default(0),
  parent_id: text('parent_id'),
  answer: text('answer'),
  featured: integer('featured', { mode: 'boolean' }).default(false)
}, (table) => [
  uniqueIndex('global_faq_locales_item_locale_unique_idx').on(table.faq_id, table.locale),
  uniqueIndex('global_faq_locales_slug_locale_unique_idx').on(table.slug, table.locale)
]);
export const global_faq_attachments = sqliteTable('global_faq_attachments', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  parent_id: text('parent_id'),
  parent_type: text('parent_type').notNull(),
  file_id: text('file_id').notNull(),
  sort: integer('sort').notNull().default(0),
  alt_override: text('alt_override'),
  crop: text('crop'),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
});
export const junction_faq_related_topics = sqliteTable('junction_faq_related_topics', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  global_id: text('global_id').notNull(),
  target_id: text('target_id').notNull(),
  sort: integer('sort').notNull().default(0),
  inverse_sort: integer('inverse_sort').notNull().default(0),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
});
export const global_nav = sqliteTable('global_nav', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  deleted_at: integer('deleted_at', { mode: 'timestamp' }),
  deleted_by: text('deleted_by'),
  title: text('title').notNull(),
  slug: text('slug').unique(),
  status: text('status').notNull(),
  author: text('author'),
  sort: integer('sort').notNull().default(0),
  parent_id: text('parent_id'),
  last_modified_by: text('last_modified_by')
});
export const global_nav_items = sqliteTable('global_nav_items', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  global_id: text('global_id').notNull(),
  sort: integer('sort').notNull().default(0),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  label: text('label'),
  url: text('url'),
  parent_id: text('parent_id')
});
export const collection_articles = sqliteTable('collection_articles', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  deleted_at: integer('deleted_at', { mode: 'timestamp' }),
  deleted_by: text('deleted_by'),
  title: text('title').notNull(),
  slug: text('slug').unique(),
  status: text('status').notNull(),
  author: text('author'),
  sort: integer('sort').notNull().default(0),
  parent_id: text('parent_id'),
  last_modified_by: text('last_modified_by'),
  meta_title: text('meta_title'),
  meta_description: text('meta_description'),
  og_title: text('og_title'),
  og_description: text('og_description'),
  canonical_url: text('canonical_url'),
  noindex: integer('noindex', { mode: 'boolean' }).default(false),
  summary: text('summary'),
  featured: integer('featured', { mode: 'boolean' }).default(false),
  readingTime: integer('readingTime'),
  section: text('section').references(() => global_topics.id)
});
export const collection_articles_hero_image = sqliteTable('collection_articles_hero_image', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  parent_id: text('parent_id'),
  parent_type: text('parent_type').notNull(),
  file_id: text('file_id').notNull(),
  sort: integer('sort').notNull().default(0),
  alt_override: text('alt_override'),
  crop: text('crop'),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
});
export const collection_articles_gallery = sqliteTable('collection_articles_gallery', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  parent_id: text('parent_id'),
  parent_type: text('parent_type').notNull(),
  file_id: text('file_id').notNull(),
  sort: integer('sort').notNull().default(0),
  alt_override: text('alt_override'),
  crop: text('crop'),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
});
export const collection_articles_link_groups = sqliteTable('collection_articles_link_groups', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  collection_id: text('collection_id').notNull(),
  sort: integer('sort').notNull().default(0),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  label: text('label'),
  pinned: integer('pinned', { mode: 'boolean' }),
  parent_id: text('parent_id')
});
export const collection_articles_link_groups_icon = sqliteTable('collection_articles_link_groups_icon', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  parent_id: text('parent_id'),
  parent_type: text('parent_type').notNull(),
  file_id: text('file_id').notNull(),
  sort: integer('sort').notNull().default(0),
  alt_override: text('alt_override'),
  crop: text('crop'),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
});
export const collection_articles_link_groups_links = sqliteTable('collection_articles_link_groups_links', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  parent_id: text('parent_id'),
  sort: integer('sort').notNull().default(0),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  title: text('title'),
  href: text('href')
});
export const collection_articles_og_image = sqliteTable('collection_articles_og_image', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  parent_id: text('parent_id'),
  parent_type: text('parent_type').notNull(),
  file_id: text('file_id').notNull(),
  sort: integer('sort').notNull().default(0),
  alt_override: text('alt_override'),
  crop: text('crop'),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
});
export const junction_articles_categories = sqliteTable('junction_articles_categories', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  collection_id: text('collection_id').notNull(),
  target_id: text('target_id').notNull(),
  sort: integer('sort').notNull().default(0),
  inverse_sort: integer('inverse_sort').notNull().default(0),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
});
export const collection_guides = sqliteTable('collection_guides', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  deleted_at: integer('deleted_at', { mode: 'timestamp' }),
  deleted_by: text('deleted_by'),
  author: text('author')
});
export const collection_guides_locales = sqliteTable('collection_guides_locales', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  guides_id: text('guides_id').notNull().references(() => collection_guides.id),
  locale: text('locale').notNull(),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  last_modified_by: text('last_modified_by'),
  title: text('title').notNull(),
  slug: text('slug').notNull(),
  status: text('status').notNull(),
  sort: integer('sort').notNull().default(0),
  parent_id: text('parent_id'),
  body: text('body')
}, (table) => [
  uniqueIndex('collection_guides_locales_item_locale_unique_idx').on(table.guides_id, table.locale),
  uniqueIndex('collection_guides_locales_slug_locale_unique_idx').on(table.slug, table.locale)
]);
export const collection_guides_cover = sqliteTable('collection_guides_cover', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  parent_id: text('parent_id'),
  parent_type: text('parent_type').notNull(),
  file_id: text('file_id').notNull(),
  sort: integer('sort').notNull().default(0),
  alt_override: text('alt_override'),
  crop: text('crop'),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
});
export const collection_guides_steps = sqliteTable('collection_guides_steps', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  collection_id: text('collection_id').notNull(),
  sort: integer('sort').notNull().default(0),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  title: text('title'),
  parent_id: text('parent_id')
});
export const junction_guides_related = sqliteTable('junction_guides_related', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  collection_id: text('collection_id').notNull(),
  target_id: text('target_id').notNull(),
  sort: integer('sort').notNull().default(0),
  inverse_sort: integer('inverse_sort').notNull().default(0),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
});
export const block_hero = sqliteTable('block_hero', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  collection_id: text('collection_id').notNull(),
  group_id: text('group_id'),
  sort: integer('sort').notNull().default(0),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  deleted_at: integer('deleted_at', { mode: 'timestamp' }),
  deleted_by: text('deleted_by'),
  title: text('title'),
  anchor: text('anchor'),
  audiences: text('audiences')
});
export const block_hero_image = sqliteTable('block_hero_image', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  parent_id: text('parent_id'),
  parent_type: text('parent_type').notNull(),
  file_id: text('file_id').notNull(),
  sort: integer('sort').notNull().default(0),
  alt_override: text('alt_override'),
  crop: text('crop'),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
});
export const block_hero_cta_buttons = sqliteTable('block_hero_cta_buttons', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  block_id: text('block_id').notNull(),
  sort: integer('sort').notNull().default(0),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  text: text('text'),
  url: text('url'),
  parent_id: text('parent_id')
});
export const block_cards = sqliteTable('block_cards', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  collection_id: text('collection_id').notNull(),
  group_id: text('group_id'),
  sort: integer('sort').notNull().default(0),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  deleted_at: integer('deleted_at', { mode: 'timestamp' }),
  deleted_by: text('deleted_by'),
  title: text('title'),
  anchor: text('anchor'),
  audiences: text('audiences'),
  heading: text('heading')
});
export const block_cards_cards = sqliteTable('block_cards_cards', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  block_id: text('block_id').notNull(),
  sort: integer('sort').notNull().default(0),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  title: text('title'),
  parent_id: text('parent_id')
});
export const block_cards_cards_image = sqliteTable('block_cards_cards_image', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  parent_id: text('parent_id'),
  parent_type: text('parent_type').notNull(),
  file_id: text('file_id').notNull(),
  sort: integer('sort').notNull().default(0),
  alt_override: text('alt_override'),
  crop: text('crop'),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
});
export const block_cards_cards_links = sqliteTable('block_cards_cards_links', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  parent_id: text('parent_id'),
  sort: integer('sort').notNull().default(0),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  label: text('label'),
  url: text('url')
});
export const junction_cards_picks = sqliteTable('junction_cards_picks', {
  id: text('id').primaryKey().notNull().$defaultFn(() => crypto.randomUUID()),
  block_id: text('block_id').notNull(),
  target_id: text('target_id').notNull(),
  sort: integer('sort').notNull().default(0),
  inverse_sort: integer('inverse_sort').notNull().default(0),
  created_at: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date())
});

// Generated relations
// Standard relations
export const global_site_social_linksRelations = relations(global_site_social_links, ({ one }) => ({
  global_id: one(global_site, {
    fields: [global_site_social_links.global_id],
    references: [global_site.id]
  })
}));
export const global_site_footer_columnsRelations = relations(global_site_footer_columns, ({ one }) => ({
  global_id: one(global_site, {
    fields: [global_site_footer_columns.global_id],
    references: [global_site.id]
  })
}));
export const global_site_footer_columns_linksRelations = relations(global_site_footer_columns_links, ({ one }) => ({
  parent_id: one(global_site_footer_columns, {
    fields: [global_site_footer_columns_links.parent_id],
    references: [global_site_footer_columns.id]
  })
}));
export const global_topicsRelations = relations(global_topics, ({ one, many }) => ({
  parent_id: one(global_topics, {
    fields: [global_topics.parent_id],
    references: [global_topics.id]
  }),
  children: many(global_topics),
  section_many: many(collection_articles)
}));
export const global_faq_localesRelations = relations(global_faq_locales, ({ one }) => ({
  faq_id: one(global_faq, {
    fields: [global_faq_locales.faq_id],
    references: [global_faq.id]
  })
}));
export const global_nav_itemsRelations = relations(global_nav_items, ({ one }) => ({
  global_id: one(global_nav, {
    fields: [global_nav_items.global_id],
    references: [global_nav.id]
  })
}));
export const collection_articles_link_groupsRelations = relations(collection_articles_link_groups, ({ one }) => ({
  collection_id: one(collection_articles, {
    fields: [collection_articles_link_groups.collection_id],
    references: [collection_articles.id]
  })
}));
export const collection_articles_link_groups_linksRelations = relations(collection_articles_link_groups_links, ({ one }) => ({
  parent_id: one(collection_articles_link_groups, {
    fields: [collection_articles_link_groups_links.parent_id],
    references: [collection_articles_link_groups.id]
  })
}));
export const collection_articlesRelations = relations(collection_articles, ({ one }) => ({
  section: one(global_topics, {
    fields: [collection_articles.section],
    references: [global_topics.id]
  })
}));
export const collection_guides_localesRelations = relations(collection_guides_locales, ({ one }) => ({
  guides_id: one(collection_guides, {
    fields: [collection_guides_locales.guides_id],
    references: [collection_guides.id]
  })
}));
export const collection_guides_stepsRelations = relations(collection_guides_steps, ({ one }) => ({
  collection_id: one(collection_guides, {
    fields: [collection_guides_steps.collection_id],
    references: [collection_guides.id]
  })
}));
export const block_hero_cta_buttonsRelations = relations(block_hero_cta_buttons, ({ one }) => ({
  block_id: one(block_hero, {
    fields: [block_hero_cta_buttons.block_id],
    references: [block_hero.id]
  })
}));
export const block_cards_cardsRelations = relations(block_cards_cards, ({ one }) => ({
  block_id: one(block_cards, {
    fields: [block_cards_cards.block_id],
    references: [block_cards.id]
  })
}));
export const block_cards_cards_linksRelations = relations(block_cards_cards_links, ({ one }) => ({
  parent_id: one(block_cards_cards, {
    fields: [block_cards_cards_links.parent_id],
    references: [block_cards_cards.id]
  })
}));
// File relations
export const global_site_logoRelations = relations(global_site_logo, ({ one }) => ({
  parent: one(global_site, {
    fields: [global_site_logo.parent_id],
    references: [global_site.id]
  }),
  file: one(files, {
    fields: [global_site_logo.file_id],
    references: [files.id]
  })
}));
export const global_site_footer_columns_iconRelations = relations(global_site_footer_columns_icon, ({ one }) => ({
  parent: one(global_site_footer_columns, {
    fields: [global_site_footer_columns_icon.parent_id],
    references: [global_site_footer_columns.id]
  }),
  file: one(files, {
    fields: [global_site_footer_columns_icon.file_id],
    references: [files.id]
  })
}));
export const global_topics_imageRelations = relations(global_topics_image, ({ one }) => ({
  parent: one(global_topics, {
    fields: [global_topics_image.parent_id],
    references: [global_topics.id]
  }),
  file: one(files, {
    fields: [global_topics_image.file_id],
    references: [files.id]
  })
}));
export const global_topics_og_imageRelations = relations(global_topics_og_image, ({ one }) => ({
  parent: one(global_topics, {
    fields: [global_topics_og_image.parent_id],
    references: [global_topics.id]
  }),
  file: one(files, {
    fields: [global_topics_og_image.file_id],
    references: [files.id]
  })
}));
export const global_faq_attachmentsRelations = relations(global_faq_attachments, ({ one }) => ({
  parent: one(global_faq, {
    fields: [global_faq_attachments.parent_id],
    references: [global_faq.id]
  }),
  file: one(files, {
    fields: [global_faq_attachments.file_id],
    references: [files.id]
  })
}));
export const collection_articles_hero_imageRelations = relations(collection_articles_hero_image, ({ one }) => ({
  parent: one(collection_articles, {
    fields: [collection_articles_hero_image.parent_id],
    references: [collection_articles.id]
  }),
  file: one(files, {
    fields: [collection_articles_hero_image.file_id],
    references: [files.id]
  })
}));
export const collection_articles_galleryRelations = relations(collection_articles_gallery, ({ one }) => ({
  parent: one(collection_articles, {
    fields: [collection_articles_gallery.parent_id],
    references: [collection_articles.id]
  }),
  file: one(files, {
    fields: [collection_articles_gallery.file_id],
    references: [files.id]
  })
}));
export const collection_articles_link_groups_iconRelations = relations(collection_articles_link_groups_icon, ({ one }) => ({
  parent: one(collection_articles_link_groups, {
    fields: [collection_articles_link_groups_icon.parent_id],
    references: [collection_articles_link_groups.id]
  }),
  file: one(files, {
    fields: [collection_articles_link_groups_icon.file_id],
    references: [files.id]
  })
}));
export const collection_articles_og_imageRelations = relations(collection_articles_og_image, ({ one }) => ({
  parent: one(collection_articles, {
    fields: [collection_articles_og_image.parent_id],
    references: [collection_articles.id]
  }),
  file: one(files, {
    fields: [collection_articles_og_image.file_id],
    references: [files.id]
  })
}));
export const collection_guides_coverRelations = relations(collection_guides_cover, ({ one }) => ({
  parent: one(collection_guides, {
    fields: [collection_guides_cover.parent_id],
    references: [collection_guides.id]
  }),
  file: one(files, {
    fields: [collection_guides_cover.file_id],
    references: [files.id]
  })
}));
export const block_hero_imageRelations = relations(block_hero_image, ({ one }) => ({
  parent: one(block_hero, {
    fields: [block_hero_image.parent_id],
    references: [block_hero.id]
  }),
  file: one(files, {
    fields: [block_hero_image.file_id],
    references: [files.id]
  })
}));
export const block_cards_cards_imageRelations = relations(block_cards_cards_image, ({ one }) => ({
  parent: one(block_cards_cards, {
    fields: [block_cards_cards_image.parent_id],
    references: [block_cards_cards.id]
  }),
  file: one(files, {
    fields: [block_cards_cards_image.file_id],
    references: [files.id]
  })
}));
// Junction table relations
export const junction_faq_related_topicsRelations = relations(junction_faq_related_topics, ({ one }) => ({
  from: one(global_faq, {
    fields: [junction_faq_related_topics.global_id],
    references: [global_faq.id]
  }),
  to: one(global_topics, {
    fields: [junction_faq_related_topics.target_id],
    references: [global_topics.id]
  })
}));
export const junction_articles_categoriesRelations = relations(junction_articles_categories, ({ one }) => ({
  from: one(collection_articles, {
    fields: [junction_articles_categories.collection_id],
    references: [collection_articles.id]
  }),
  to: one(global_topics, {
    fields: [junction_articles_categories.target_id],
    references: [global_topics.id]
  })
}));
export const junction_guides_relatedRelations = relations(junction_guides_related, ({ one }) => ({
  from: one(collection_guides, {
    fields: [junction_guides_related.collection_id],
    references: [collection_guides.id]
  }),
  to: one(collection_articles, {
    fields: [junction_guides_related.target_id],
    references: [collection_articles.id]
  })
}));
export const junction_cards_picksRelations = relations(junction_cards_picks, ({ one }) => ({
  from: one(block_cards, {
    fields: [junction_cards_picks.block_id],
    references: [block_cards.id]
  }),
  to: one(collection_articles, {
    fields: [junction_cards_picks.target_id],
    references: [collection_articles.id]
  })
}));