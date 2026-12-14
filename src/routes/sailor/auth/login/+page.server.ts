import type { PageServerLoad } from './$types';
import * as env from '$app/env/private';
import { db } from 'sailorcms/core/db/index.server';
import { users } from '$sailor/generated/schema';
import { SystemSettingsService } from 'sailorcms/core/services/settings.server';

export const load: PageServerLoad = async () => {
  const hasGitHubOAuth = !!(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET);

  // Use service directly in load function since remote functions can't be called during SSR
  // Sign-up stays open for the first account on an empty install
  const registrationEnabled =
    (await SystemSettingsService.isRegistrationEnabled()) ||
    !(await db.select({ id: users.id }).from(users).limit(1))[0];

  return {
    hasGitHubOAuth,
    registrationEnabled
  };
};
