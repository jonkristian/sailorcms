export const settings = {
  content: {
    i18n: { locales: ['en', 'nb'], default: 'en', fallback: 'default' }
  },
  blocks: {
    groups: {
      enabled: true,
      fields: {
        layout: {
          type: 'select',
          label: 'Layout',
          default: 'stack',
          options: [
            { label: 'Stack', value: 'stack' },
            { label: 'Grid', value: 'grid' }
          ]
        }
      }
    }
  }
};
