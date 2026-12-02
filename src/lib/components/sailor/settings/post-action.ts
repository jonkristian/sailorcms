import { deserialize } from '$app/forms';

/**
 * Post to one of the current page's form actions, e.g. `postAction('save', form)`.
 * Returns the action's result: `success` with its data, or `failure` with its error.
 */
export async function postAction(action: string, values: Record<string, string> = {}) {
  const body = new FormData();
  for (const [key, value] of Object.entries(values)) body.set(key, value);
  const response = await fetch(`?/${action}`, {
    method: 'POST',
    body,
    headers: { 'x-sveltekit-action': 'true' }
  });
  const result = deserialize(await response.text());
  return {
    ok: result.type === 'success' || result.type === 'redirect',
    error: result.type === 'failure' ? (result.data?.error as string | undefined) : undefined
  };
}
