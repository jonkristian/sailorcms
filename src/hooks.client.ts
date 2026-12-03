import type { HandleClientError } from '@sveltejs/kit/hooks';

export const handleError: HandleClientError = async ({ kind, error, event }) => {
  // App errors (error(...)) and framework errors (404s) carry a safe message already.
  if (kind !== 'unknown') return;

  const errorId = crypto.randomUUID();

  // The error itself as well, so the console shows its stack
  console.error('Client error:', { errorId, url: event.url?.href }, error);

  return {
    message: 'Something went wrong. Please try again.',
    errorId
  };
};
