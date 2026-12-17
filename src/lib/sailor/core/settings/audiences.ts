// `content.audiences` declaration reader. Sync, no DB; safe to bundle for the client.

import * as generatedSettings from '$sailor/generated/settings';
import { slugify } from '../utils/common';
import { audiencesOf } from '../content/audiences';
import type { ContentAudienceSettings } from './types';

export interface AudienceConfig {
  label: string | null;
  options: Array<{ value: string; label: string }>;
  default: string;
}

/**
 * The project's audiences from `templates/settings.ts`, with option values tidied
 * and the default filled in. Null when none are configured.
 */
export function getAudienceConfig(): AudienceConfig | null {
  if (cached === undefined) cached = readAudienceConfig();
  return cached;
}

let cached: AudienceConfig | null | undefined;

function readAudienceConfig(): AudienceConfig | null {
  const audiences = (generatedSettings as any).settings?.content?.audiences as
    Partial<ContentAudienceSettings> | undefined;
  if (!audiences || !Array.isArray(audiences.options)) return null;
  const options = audiences.options
    .map((option) => {
      const value = slugify(String(option?.value ?? ''));
      return { value, label: String(option?.label || value) };
    })
    .filter(
      (option, i, all) => option.value && all.findIndex((o) => o.value === option.value) === i
    );
  if (options.length === 0) return null;
  const chosen = slugify(String(audiences.default ?? ''));
  return {
    label: typeof audiences.label === 'string' && audiences.label ? audiences.label : null,
    options,
    default: options.some((o) => o.value === chosen) ? chosen : options[0].value
  };
}

/** The labels of the audiences in `value`, in the settings' order; empty for everyone. */
export function audienceLabels(config: AudienceConfig | null, value: unknown): string[] {
  if (!config) return [];
  const chosen = audiencesOf(value);
  return config.options.filter((o) => chosen.includes(o.value)).map((o) => o.label);
}
