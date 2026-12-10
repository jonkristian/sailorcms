export const heroBlock = {
  name: 'Hero Section',
  slug: 'hero',
  description: 'A full-width hero section with title, subtitle, and optional image',
  icon: 'PanelTop',
  category: 'Layout',
  options: {
    titleField: 'title'
  },
  fields: {
    title: {
      type: 'string',
      required: true,
      label: 'Title'
    },
    subtitle: {
      type: 'string',
      label: 'Subtitle',
      // An accent word in the line, in the site's own italic or bold
      marks: ['italic', 'bold']
    },
    content: {
      type: 'wysiwyg',
      label: 'Content'
    },
    background_image: {
      type: 'file',
      label: 'Background Image',
      items: {
        fileType: 'image',
        accept: 'image/*'
      }
    },
    sort: {
      hidden: true
    }
  }
};
