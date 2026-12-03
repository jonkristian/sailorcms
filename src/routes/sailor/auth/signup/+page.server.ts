import type { PageServerLoad } from './$types';
import * as env from '$app/env/private';
import { redirect } from '@sveltejs/kit';
import { db } from 'sailorcms/core/db/index.server';
import { users } from '$sailor/generated/schema';
import { SystemSettingsService } from 'sailorcms/core/services/settings.server';

export const load: PageServerLoad = async () => {
  // With registration off, sign-up is closed, except for the first account on an
  // empty install (which becomes the admin). Anyone else lands on sign-in with a note.
  const registrationEnabled = await SystemSettingsService.isRegistrationEnabled();
  if (!registrationEnabled) {
    const [anyone] = await db.select({ id: users.id }).from(users).limit(1);
    if (anyone) redirect(303, '/sailor/auth/login?message=registration-closed');
  }

  // Check if GitHub OAuth is configured
  const hasGitHubOAuth = !!(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET);

  return {
    hasGitHubOAuth,
    registrationEnabled
  };
};
