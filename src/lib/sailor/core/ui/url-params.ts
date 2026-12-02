/**
 * A link to `url` with `patch` applied to its query: a value sets a parameter, an empty
 * one removes it. The page number goes too, since the list it counted has changed.
 */
export function withParams(
  url: { href: string },
  patch: Record<string, string | null | undefined>
): string {
  const next = new URL(url.href);
  for (const [key, value] of Object.entries(patch)) {
    if (value) next.searchParams.set(key, value);
    else next.searchParams.delete(key);
  }
  next.searchParams.delete('page');
  return next.pathname + next.search;
}
