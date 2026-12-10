import { getCollections } from 'sailorcms/utils/index';
import type { PageServerLoad } from './$types';

// The front page: the three newest posts and the site's pages
export const load: PageServerLoad = async () => {
  const [posts, pages] = await Promise.all([
    getCollections('posts', {
      status: 'published',
      limit: 3,
      orderBy: 'created_at',
      order: 'desc',
      baseUrl: '/blog'
    }),
    getCollections('pages', {
      status: 'published',
      limit: 6,
      baseUrl: '/pages'
    })
  ]);

  return { posts: posts.items, pages: pages.items };
};
