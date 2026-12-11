import type { LayoutServerLoad } from './$types';
import { getGlobals, getSiteSettings } from 'sailorcms/utils/index';

// Sailor's hook drops the trailing slash itself, so an old URL ending in one
// reaches its redirect in one hop.
export const trailingSlash = 'ignore';

export const load: LayoutServerLoad = async (event) => {
  // The site's name and language from settings; contact and social links from
  // the Site Details global, edited under Globals in the admin
  const [siteSettings, details] = await Promise.all([
    getSiteSettings(),
    getGlobals('details').catch(() => null)
  ]);

  return {
    user: event.locals.user,
    siteSettings,
    details
  };
};
