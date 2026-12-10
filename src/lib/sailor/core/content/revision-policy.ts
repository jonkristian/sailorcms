// Whether a template keeps revisions, and how many. Pure, so the admin page and
// the server read the same rule.

export const DEFAULT_REVISION_KEEP = 50;

/**
 * How many revisions to keep per item, or `null` when the template keeps none.
 * Collections keep revisions unless `options.revisions` is `false`; globals
 * only when it is set, since the admin has no history view for them yet.
 */
export function revisionsKeep(kind: 'collection' | 'global', value: unknown): number | null {
  if (value === undefined) return kind === 'collection' ? DEFAULT_REVISION_KEEP : null;
  if (!value) return null;
  if (value === true) return DEFAULT_REVISION_KEEP;
  if (typeof value === 'object') {
    const keep = (value as { keep?: unknown }).keep;
    if (typeof keep === 'number' && keep > 0) return Math.floor(keep);
  }
  return null;
}
