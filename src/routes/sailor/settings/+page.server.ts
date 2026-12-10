import { fail, error } from '@sveltejs/kit';
import { SystemSettingsService } from 'sailorcms/core/services/settings.server';
import { getContentSettings } from 'sailorcms/core/settings/i18n';
import { log } from 'sailorcms/core/utils/logger';
import { MCP_ENABLED_SETTING, isMcpEnabled, mcpUrl } from 'sailorcms/core/mcp/endpoint.server';
import { m } from '$sailor/i18n';
import type { PageServerLoad, Actions } from './$types';

export const load: PageServerLoad = async ({ parent, locals, url }) => {
  // Check permission to view settings
  if (!(await locals.security.hasPermission('read', 'settings'))) {
    throw error(403, 'Access denied: You do not have permission to view settings');
  }

  // Get shared settings data from layout
  const { settingsData } = await parent();

  // Use services directly in load function since remote functions can't be called during SSR
  const siteName = await SystemSettingsService.getSetting('site.name');
  const siteUrl = await SystemSettingsService.getSetting('site.url');
  const siteDescription = await SystemSettingsService.getSetting('site.description');
  const siteLang = await SystemSettingsService.getSetting('site.lang');
  const allowRegistration = await SystemSettingsService.isRegistrationEnabled();
  const allowMcp = await isMcpEnabled();

  // Create header actions for payload preview
  const headerActions = [];
  headerActions.push({
    type: 'payload-preview',
    props: {
      type: 'settings',
      id: 'settings',
      title: m.payload_title_settings(),
      expandedCategory: 'site',
      initialPayload: settingsData
    }
  });

  return {
    // Locales the project has content for. The site-language picker offers
    // these first, since any other tag is one the site has no content in.
    contentLocales: getContentSettings().locales ?? [],
    settings: {
      siteName: siteName || 'My Website',
      siteUrl: siteUrl || '',
      siteDescription: siteDescription || '',
      siteLang: siteLang || '',
      allowRegistration: allowRegistration,
      allowMcp
    },
    mcpUrl: mcpUrl(url.origin),
    headerActions,
    permissions: {
      canUpdate: await locals.security.hasPermission('update', 'settings')
    }
  };
};

export const actions: Actions = {
  save: async ({ request, locals }) => {
    // Check if user has permission to update settings
    if (!(await locals.security.hasPermission('update', 'settings'))) {
      return fail(403, { error: 'You do not have permission to update settings' });
    }
    const formData = await request.formData();
    const siteName = formData.get('siteName') as string;
    const siteUrl = formData.get('siteUrl') as string;
    const siteDescription = formData.get('siteDescription') as string;
    const siteLang = formData.get('siteLang') as string;
    const allowRegistration = formData.get('allowRegistration') === 'on';
    const allowMcp = formData.get('allowMcp') === 'on';

    // BCP-47 sanity: letters, digits, dashes only. Empty string clears.
    if (siteLang && !/^[A-Za-z0-9-]+$/.test(siteLang.trim())) {
      return fail(400, { error: 'Site language must be a BCP-47 tag (e.g. en, en-US, nb-NO)' });
    }

    // Basic validation
    if (!siteName || siteName.trim().length === 0) {
      return fail(400, { error: 'Site name is required' });
    }

    try {
      // Use SystemSettingsService directly (can't use remote functions in server actions)
      await Promise.all([
        SystemSettingsService.setSetting('site.name', siteName.trim(), 'site', 'Site name'),
        siteUrl && siteUrl.trim()
          ? SystemSettingsService.setSetting('site.url', siteUrl.trim(), 'site', 'Site base URL')
          : SystemSettingsService.deleteSetting('site.url'),
        siteDescription && siteDescription.trim()
          ? SystemSettingsService.setSetting(
              'site.description',
              siteDescription.trim(),
              'site',
              'Site description'
            )
          : SystemSettingsService.deleteSetting('site.description'),
        siteLang && siteLang.trim()
          ? SystemSettingsService.setSetting(
              'site.lang',
              siteLang.trim(),
              'site',
              'Default language of the public site (BCP-47, e.g. en, nb-NO)'
            )
          : SystemSettingsService.deleteSetting('site.lang'),
        SystemSettingsService.setRegistrationEnabled(allowRegistration),
        allowMcp
          ? SystemSettingsService.setSetting(
              MCP_ENABLED_SETTING,
              'true',
              'mcp',
              'Allow MCP clients'
            )
          : SystemSettingsService.deleteSetting(MCP_ENABLED_SETTING)
      ]);

      return { success: true, message: 'Site settings updated successfully' };
    } catch (error) {
      log.error('Settings update exception', {}, error as Error);
      return fail(500, { error: 'Failed to save site settings' });
    }
  }
};
