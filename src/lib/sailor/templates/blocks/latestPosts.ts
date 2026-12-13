export const latestPostsBlock = {
  name: 'Latest Posts',
  slug: 'latest-posts',
  description: 'The newest posts, pulled from the posts collection',
  icon: 'Newspaper',
  category: 'Content',
  options: {
    titleField: 'title'
  },
  fields: {
    // No content fields: the posts come from the collection at render
    title: { hidden: true },
    sort: { hidden: true }
  }
};
