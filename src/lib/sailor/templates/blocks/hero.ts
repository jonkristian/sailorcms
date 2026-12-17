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
      description: 'Short line under the title; italic marks the accent word',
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
      description: 'Shown behind the title, darkened for contrast',
      items: {
        fileType: 'image',
        accept: 'image/*',
        crop: { aspectRatio: 16 / 9 }
      }
    },
    sort: {
      hidden: true
    }
  }
};
