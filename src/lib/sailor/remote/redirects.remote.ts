import { command, getRequestEvent } from '$app/server';
import { error } from '@sveltejs/kit';
import { can } from 'sailorcms/core/security.server';
import {
  clearSuggestions,
  deleteBrokenLinks,
  deleteRedirects,
  redirectToSuggestions,
  saveRedirect,
  setBrokenLinksIgnored,
  type RedirectInput
} from 'sailorcms/core/redirects/manage.server';

/** Redirects are about content URLs: managing them takes the right to edit content. */
function editor(): string | null {
  if (!can('update', 'content')) error(403, 'You may not manage redirects');
  return getRequestEvent().locals.user?.id ?? null;
}

const ids = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);

export const saveRedirectCommand = command('unchecked', async (input: RedirectInput) => {
  const userId = editor();
  return saveRedirect(
    {
      id: input.id ? String(input.id) : undefined,
      from: String(input.from ?? ''),
      to: String(input.to ?? ''),
      status: Number(input.status),
      active: input.active !== false
    },
    userId
  );
});

export const deleteRedirectsCommand = command('unchecked', async (input: { ids: string[] }) => {
  editor();
  return { deleted: await deleteRedirects(ids(input.ids)) };
});

export const ignoreBrokenLinks = command(
  'unchecked',
  async (input: { ids: string[]; ignored: boolean }) => {
    editor();
    await setBrokenLinksIgnored(ids(input.ids), input.ignored !== false);
  }
);

export const deleteBrokenLinksCommand = command('unchecked', async (input: { ids: string[] }) => {
  editor();
  await deleteBrokenLinks(ids(input.ids));
});

export const redirectBrokenLinks = command('unchecked', async (input: { ids: string[] }) => {
  const userId = editor();
  return { redirected: await redirectToSuggestions(ids(input.ids), userId) };
});

export const refreshSuggestions = command(async () => {
  editor();
  await clearSuggestions();
});
