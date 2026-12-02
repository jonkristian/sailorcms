import { page } from '$app/state';
import { resolvePreferences, type UserPreferences } from 'sailorcms/core/utils/user-preferences';
import { updateMyPreferences } from 'sailorcms/remote/users.remote';

// Set only from a click in the browser, so the server never holds per-user state here
const chosen = $state<Partial<UserPreferences>>({});

/** One of the signed-in user's UI preferences: what they just picked, else what's saved. */
export function uiPreference<K extends keyof UserPreferences>(key: K): UserPreferences[K] {
  if (key in chosen) return chosen[key];
  const raw = (page.data?.user as { preferences?: string } | undefined)?.preferences;
  return resolvePreferences(raw)[key];
}

/** Applies a preference at once and saves it in the background. */
export function setUiPreference<K extends keyof UserPreferences>(
  key: K,
  value: UserPreferences[K]
) {
  chosen[key] = value;
  updateMyPreferences({ patch: { [key]: value } }).catch(() => {});
}
