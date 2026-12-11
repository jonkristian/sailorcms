// Fixture globals: one of each data type, plus a localized repeatable.

export const globalDefinitions = {
  site: {
    name: { singular: 'Site', plural: 'Site' },
    slug: 'site',
    dataType: 'flat',
    fields: {
      email: { type: 'string', label: 'Email' },
      maintenance: { type: 'boolean', label: 'Maintenance' },
      logo: { type: 'file', label: 'Logo', items: { fileType: 'image' } },
      socialLinks: {
        type: 'array',
        label: 'Social links',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string', label: 'Title' },
            url: { type: 'string', label: 'URL' }
          }
        }
      },
      footerColumns: {
        type: 'array',
        label: 'Footer columns',
        items: {
          type: 'object',
          properties: {
            heading: { type: 'string', label: 'Heading' },
            icon: { type: 'file', label: 'Icon', items: { fileType: 'image' } },
            links: {
              type: 'array',
              label: 'Links',
              items: {
                type: 'object',
                properties: {
                  label: { type: 'string', label: 'Label' },
                  url: { type: 'string', label: 'URL' }
                }
              }
            }
          }
        }
      }
    }
  },
  topics: {
    name: { singular: 'Topic', plural: 'Topics' },
    slug: 'topics',
    dataType: 'repeatable',
    options: { sortable: true, nestable: true, basePath: '/topics/', seo: true },
    fields: {
      title: { label: 'Name' },
      description: { type: 'text', label: 'Description' },
      image: { type: 'file', label: 'Image', items: { fileType: 'image' } },
      parent_id: {
        type: 'relation',
        label: 'Parent',
        relation: { type: 'one-to-many', targetGlobal: 'topics' }
      },
      articles: {
        type: 'reverse',
        label: 'Articles',
        reverse: { fromCollection: 'articles', field: 'categories' }
      }
    }
  },
  faq: {
    name: { singular: 'FAQ', plural: 'FAQs' },
    slug: 'faq',
    dataType: 'repeatable',
    localized: true,
    options: { sortable: true, revisions: true },
    fields: {
      answer: { type: 'textarea', label: 'Answer' },
      featured: { type: 'boolean', label: 'Featured', default: false },
      tags: { type: 'tags', label: 'Tags' },
      attachments: {
        type: 'file',
        label: 'Attachments',
        items: { fileType: 'all', multiple: true }
      },
      relatedTopics: {
        type: 'relation',
        label: 'Related topics',
        relation: { type: 'many-to-many', targetGlobal: 'topics' }
      }
    }
  },
  nav: {
    name: { singular: 'Menu', plural: 'Menus' },
    slug: 'nav',
    dataType: 'relational',
    options: { sortable: true },
    fields: {
      items: {
        type: 'array',
        label: 'Items',
        nestable: true,
        items: {
          type: 'object',
          properties: {
            label: { type: 'string', label: 'Label' },
            url: { type: 'string', label: 'URL' },
            parent_id: { type: 'string', label: 'Parent', hidden: true }
          }
        }
      }
    }
  }
};
