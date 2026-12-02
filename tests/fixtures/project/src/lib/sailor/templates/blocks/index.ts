// Fixture blocks: files, arrays, nested arrays and a many-to-many.

export const blockDefinitions = {
  hero: {
    name: 'Hero',
    slug: 'hero',
    fields: {
      title: { type: 'string', label: 'Title' },
      image: { type: 'file', label: 'Image', items: { fileType: 'image' } },
      ctaButtons: {
        type: 'array',
        label: 'CTA buttons',
        items: {
          type: 'object',
          properties: {
            text: { type: 'string', label: 'Text' },
            url: { type: 'string', label: 'URL' }
          }
        }
      }
    }
  },
  cards: {
    name: 'Cards',
    slug: 'cards',
    fields: {
      heading: { type: 'string', label: 'Heading' },
      picks: {
        type: 'relation',
        label: 'Picked articles',
        relation: { type: 'many-to-many', targetCollection: 'articles' }
      },
      cards: {
        type: 'array',
        label: 'Cards',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string', label: 'Title' },
            image: { type: 'file', label: 'Image', items: { fileType: 'image' } },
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
  }
};
