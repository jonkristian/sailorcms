import type { LayoutServerLoad } from './$types';
import { getGlobals, getSiteSettings } from 'sailorcms/utils/index';

type Details = {
  email?: string;
  address?: string;
  socialMedia?: { title: string; url: string }[];
  footerText?: string;
};

export const load: LayoutServerLoad = async (event) => {
  // The site's name and language from settings; contact and social links from
  // the Site Details global, edited under Globals in the admin
  const [siteSettings, details] = await Promise.all([
    getSiteSettings(),
    getGlobals('details').catch(() => null) as Promise<Details | null>
  ]);

  return {
    user: event.locals.user,
    siteSettings,
    details: details ?? {}
  };
};
