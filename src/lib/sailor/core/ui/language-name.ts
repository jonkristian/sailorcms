import { m } from '$sailor/i18n';

/**
 * A language's name in the admin's own language, so a Norwegian admin reads
 * "Nederlandsk" rather than "Dutch". Unknown or malformed tags fall back to the raw code.
 */
export function languageName(code: string): string {
  try {
    const names = new Intl.DisplayNames([m.locale_display_language()], { type: 'language' });
    return names.of(code) ?? code;
  } catch {
    return code;
  }
}
