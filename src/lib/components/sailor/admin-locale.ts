import { page } from '$app/state';
import { locales, m, setLocale, type Locale } from '$sailor/i18n';
import { updateMyPreferences } from 'sailorcms/remote/users.remote.js';
import { resolvePreferences } from 'sailorcms/core/utils/user-preferences';

/** The admin interface languages, with "auto" (follow the browser) first. */
export function adminLocaleOptions(): { value: string; label: string }[] {
  return [
    { value: 'auto', label: m.account_field_language_auto() },
    ...locales.map((code) => ({
      value: code,
      label: code === 'en' ? 'English' : code === 'nb-NO' ? 'Norsk (bokmål)' : code
    }))
  ];
}

/** The signed-in user's chosen admin language, or "auto". */
export function currentAdminLocale(): string {
  return resolvePreferences(page.data?.user?.preferences as any).language ?? 'auto';
}

/** Switch the admin language, save it as the user's preference and reload. */
export async function changeAdminLocale(value: string): Promise<void> {
  if (!value) return;
  // Apply right away so reactive strings flip before the reload
  if (value !== 'auto' && (locales as readonly string[]).includes(value)) {
    setLocale(value as Locale, { reload: false });
  }
  if (page.data?.user) {
    try {
      await updateMyPreferences({ patch: { language: value } });
    } catch (err) {
      console.error('Failed to persist language preference:', err);
    }
  }
  // A full reload re-renders strings cached in derived closures.
  // `location.assign(href)` navigates reliably where `location.reload()` sometimes didn't in dev.
  window.location.assign(window.location.href);
}
