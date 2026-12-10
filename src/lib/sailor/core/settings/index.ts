import type { CMSSettings } from './types';

// User settings will be loaded dynamically

// Core CMS defaults - users can override these in templates/settings.ts
const defaultCMSSettings: CMSSettings = {
  storage: {
    providers: {
      local: {
        uploadDir: 'static/uploads',
        publicUrl: '/uploads'
      }
    },
    images: {
      maxFileSize: '10.0MB',
      maxWidth: 2560,
      maxHeight: 2560
    },
    upload: {
      maxFileSize: '10.0MB',
      allowedTypes: ['*/*'],
      folderStructure: 'flat'
    }
  },
  cache: {
    enabled: true,
    maxSize: '1GB'
  },
  system: {}
};

// Deep merge helper for nested objects
function deepMerge<T>(target: T, source: Partial<T>): T {
  const result = { ...target };

  for (const key in source) {
    if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
      result[key] = deepMerge(
        result[key] || ({} as T[Extract<keyof T, string>]),
        source[key] as any
      );
    } else if (source[key] !== undefined) {
      result[key] = source[key] as T[Extract<keyof T, string>];
    }
  }

  return result;
}

/** Flat dotted keys ('a.b.c') as a nested object. */
function nest(entries: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(entries)) {
    const path = key.split('.');
    let current = out;
    for (const part of path.slice(0, -1)) {
      current = (current[part] ??= {}) as Record<string, unknown>;
    }
    current[path[path.length - 1]] = value;
  }
  return out;
}

/**
 * The effective settings: core defaults, then templates/settings.ts, then
 * values changed in the admin (the settings table), then environment variables.
 */
export async function getSettings(): Promise<CMSSettings> {
  let settings = defaultCMSSettings;

  try {
    const generatedSettings = await import('$sailor/generated/settings');
    const userSettings = (generatedSettings.settings || {}) as unknown as Partial<CMSSettings>;
    settings = deepMerge<CMSSettings>(settings, userSettings);
  } catch (error) {
    console.warn('No template settings found, using defaults:', (error as Error)?.message);
  }

  try {
    const { SystemSettingsService } = await import('../services/settings.server');
    const stored: Record<string, unknown> = {};
    for (const row of await SystemSettingsService.getAllSettings()) {
      try {
        stored[row.key] = JSON.parse(row.value);
      } catch {
        stored[row.key] = row.value;
      }
    }
    settings = deepMerge<CMSSettings>(settings, nest(stored) as Partial<CMSSettings>);
  } catch (error) {
    console.warn('Could not load database settings, using template defaults:', error);
  }

  const { envSettingEntries } = await import('./env.server');
  settings = deepMerge<CMSSettings>(settings, nest(envSettingEntries()) as Partial<CMSSettings>);

  return settings;
}

// Utility function to parse human-readable file sizes
export function parseFileSize(sizeString: string): number {
  const match = sizeString.match(/^(\d+(?:\.\d+)?)\s*(KB|MB|GB|TB)$/i);
  if (!match) {
    throw new Error(`Invalid file size format: ${sizeString}. Expected format like "10.0MB"`);
  }

  const [, value, unit] = match;
  const numValue = parseFloat(value);

  const multipliers: Record<string, number> = {
    KB: 1024,
    MB: 1024 * 1024,
    GB: 1024 * 1024 * 1024,
    TB: 1024 * 1024 * 1024 * 1024
  };

  return Math.round(numValue * multipliers[unit.toUpperCase()]);
}
