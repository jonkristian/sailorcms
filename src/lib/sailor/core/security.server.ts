import { getRequestEvent } from '$app/server';

/**
 * Whether the current request's user may perform `action` on `resource`.
 *
 * Remote functions are served under `/_app/remote/…`, outside the `/sailor`
 * login gate in the hooks, so every one that reads or writes CMS data must
 * check this itself.
 */
export async function can(action: string, resource: string): Promise<boolean> {
  const { locals } = getRequestEvent();
  return await locals.security.hasPermission(action, resource);
}
