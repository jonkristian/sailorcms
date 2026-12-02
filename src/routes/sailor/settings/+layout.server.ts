import { SystemSettingsService } from 'sailorcms/core/services/settings.server';
import { tryParseJson } from 'sailorcms/core/utils/common';
import { TagService } from 'sailorcms/core/services/tag.server';
import { countFailedMailEvents } from 'sailorcms/core/services/mail-events.server';

export const load = async () => {
  // Get raw settings data for payload preview - shared across all settings pages
  const allSettings = await SystemSettingsService.getAllSettings();

  // Group settings by category for better organization
  const settingsData: Record<string, any> = {};

  for (const setting of allSettings) {
    const category = setting.category || 'uncategorized';

    if (!settingsData[category]) {
      settingsData[category] = {};
    }

    settingsData[category][setting.key] = {
      value: tryParseJson(setting.value),
      source: setting.source
    };
  }

  // For the section menu: the site's name, and what needs a look
  const [failedMail, tags] = await Promise.all([
    countFailedMailEvents().catch(() => 0),
    TagService.getAllTags().catch(() => [])
  ]);

  return {
    settingsData,
    siteName: (settingsData.site?.['site.name']?.value as string | undefined) ?? '',
    nav: { failedMail, tags: tags.length }
  };
};
