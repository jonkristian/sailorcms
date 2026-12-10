import { getCollections, getSiteSettings } from 'sailorcms/utils/index';
import { extractSEO, generateMetaTags, generateJsonLd } from 'sailorcms/utils/content/seo';
import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

// Pages live at the site's root: /<slug>, and a child page under its parent's
// path. Routes of their own (blog, search) win over this one.
export const load: PageServerLoad = async ({ params }) => {
  const slug = params.path.split('/').pop();
  if (!slug) error(404, 'Page not found');

  const page = await getCollections('pages', {
    itemSlug: slug,
    status: 'published',
    includeBlocks: true, // Include blocks for page content
    loadFullFileObjects: true // Images as files, so they carry their alt text
  });

  if (!page) error(404, 'Page not found');
  // A page reached by its slug under the wrong parent goes to where it lives
  if (page.url !== `/${params.path}`) redirect(308, page.url);

  // Get site configuration for proper site name
  const siteConfig = await getSiteSettings();

  const seoData = await extractSEO(page, {
    siteName: siteConfig.siteName || 'Sailor CMS',
    siteDescription: siteConfig.siteDescription,
    siteLang: siteConfig.siteLang
    // ogType defaults to 'website' — pages aren't articles
  });

  // Generate HTML meta tags for the head
  const metaTags = generateMetaTags(seoData);

  // JSON-LD: BreadcrumbList only (no Article block for plain pages)
  const jsonLd = await generateJsonLd(page, {
    siteName: siteConfig.siteName,
    siteUrl: siteConfig.siteUrl
  });

  return {
    page, // Automatically includes .url and .breadcrumbs properties
    blocks: page.blocks || [], // Blocks are loaded when withRelations: true
    seoData,
    metaTags,
    jsonLd
  };
};
