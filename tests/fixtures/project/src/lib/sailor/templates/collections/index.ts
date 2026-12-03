// Fixture collections. Together with the globals and blocks they cover every
// way a field can be stored, plain and localized.

export const collectionDefinitions = {
  articles: {
    name: { singular: 'Article', plural: 'Articles' },
    slug: 'articles',
    options: { blocks: true, nestable: true, sortable: true, revisions: true, seo: true },
    fields: {
      summary: { type: 'textarea', label: 'Summary' },
      featured: { type: 'boolean', label: 'Featured', default: false },
      readingTime: { type: 'number', label: 'Reading time' },
      heroImage: { type: 'file', label: 'Hero image', items: { fileType: 'image' } },
      gallery: { type: 'file', label: 'Gallery', items: { fileType: 'image', multiple: true } },
      tags: { type: 'tags', label: 'Tags' },
      categories: {
        type: 'relation',
        label: 'Categories',
        relation: { type: 'many-to-many', targetGlobal: 'topics' }
      },
      section: {
        type: 'relation',
        label: 'Section',
        relation: { type: 'one-to-many', targetGlobal: 'topics' }
      },
      guides: {
        type: 'reverse',
        label: 'Guides',
        reverse: { fromCollection: 'guides', field: 'related' }
      },
      linkGroups: {
        type: 'array',
        label: 'Link groups',
        items: {
          type: 'object',
          properties: {
            label: { type: 'string', label: 'Label' },
            pinned: { type: 'boolean', label: 'Pinned' },
            icon: { type: 'file', label: 'Icon', items: { fileType: 'image' } },
            links: {
              type: 'array',
              label: 'Links',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string', label: 'Title' },
                  href: { type: 'string', label: 'Href' }
                }
              }
            }
          }
        }
      }
    }
  },
  guides: {
    name: { singular: 'Guide', plural: 'Guides' },
    slug: 'guides',
    localized: true,
    options: { blocks: true },
    fields: {
      body: { type: 'wysiwyg', label: 'Body' },
      cover: { type: 'file', label: 'Cover', items: { fileType: 'image' } },
      tags: { type: 'tags', label: 'Tags' },
      related: {
        type: 'relation',
        label: 'Related articles',
        relation: { type: 'many-to-many', targetCollection: 'articles' }
      },
      steps: {
        type: 'array',
        label: 'Steps',
        nestable: true,
        items: {
          type: 'object',
          properties: {
            title: { type: 'string', label: 'Title' },
            parent_id: { type: 'string', label: 'Parent', hidden: true }
          }
        }
      }
    }
  }
};
