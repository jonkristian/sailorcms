export const mediaTextBlock = {
  name: 'Media Text Section',
  slug: 'media-text',
  description: 'A section with a title, subtitle, and image on the left or right',
  icon: 'Columns2',
  category: 'Media',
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
      description: 'Small line above the title'
    },
    content: {
      type: 'wysiwyg',
      label: 'Content'
    },
    image: {
      type: 'file',
      label: 'Image',
      items: {
        fileType: 'image',
        crop: { aspectRatio: 3 / 2 }
      }
    },
    image_position: {
      type: 'select',
      label: 'Image Position',
      description: 'Which side the image sits on wide screens',
      options: [
        { label: 'Left', value: 'left' },
        { label: 'Right', value: 'right' }
      ]
    },
    sort: {
      hidden: true
    }
  }
};
