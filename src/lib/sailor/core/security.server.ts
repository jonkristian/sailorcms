import { getRequestEvent } from '$app/server';
import * as generatedSettings from '$sailor/generated/settings';
import { permits, resolveRoles } from './permissions';
import type { RoleSettings } from './settings/types';

/** The project's roles: `roles` in templates/settings.ts over the core defaults. */
export const roleSettings: RoleSettings = resolveRoles(
  (generatedSettings as { settings?: { roles?: Partial<RoleSettings> } }).settings?.roles
);

/** Whether `role` may perform `action` on `resource`. */
export function roleCan(role: string | null | undefined, action: string, resource: string) {
  return permits(roleSettings, role, action, resource);
}

/**
 * Whether the current request's user may perform `action` on `resource`.
 *
 * Remote functions are served under `/_app/remote/…`, outside the `/sailor`
 * login gate in the hooks, so every one that reads or writes CMS data must
 * check this itself.
 */
export function can(action: string, resource: string): boolean {
  const { locals } = getRequestEvent();
  return locals.security.hasPermission(action, resource);
}
