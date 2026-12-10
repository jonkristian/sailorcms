import { SystemSettingsService } from 'sailorcms/core/services/settings.server';
import { envSettingEntries } from 'sailorcms/core/settings/env.server';
import { tryParseJson } from 'sailorcms/core/utils/common';
import { TagService } from 'sailorcms/core/services/tag.server';
import { countFailedMailEvents } from 'sailorcms/core/services/mail-events.server';

export const load = async () => {
  // For the payload preview on every settings page: values changed in the
  // admin, and those from env, grouped by category
  const settingsData: Record<string, Record<string, { value: unknown; source: string }>> = {};
  const add = (category: string, key: string, value: unknown, source: string) => {
    (settingsData[category] ??= {})[key] = { value, source };
  };
  for (const setting of await SystemSettingsService.getAllSettings()) {
    add(setting.category || 'uncategorized', setting.key, tryParseJson(setting.value), 'user');
  }
  for (const [key, value] of Object.entries(envSettingEntries())) {
    add(key.split('.')[0], key, value, 'env');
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
