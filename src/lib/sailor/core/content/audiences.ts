// Audiences on blocks and groups: the sides of the site (`content.audiences` in
// settings.ts) a block is shown to. Stored as the option values separated by spaces,
// like a class list; empty means everyone.

/** A block's or group's audiences as a list of option values. Empty means everyone. */
export function audiencesOf(value: unknown): string[] {
  const raw = Array.isArray(value) ? value.join(' ') : typeof value === 'string' ? value : '';
  return [...new Set(raw.split(/[\s,]+/).filter(Boolean))];
}

/** Audiences as stored: the values separated by spaces, or null for everyone. */
export function audiencesValue(value: unknown): string | null {
  const list = audiencesOf(value);
  return list.length ? list.join(' ') : null;
}

/** Whether a block or group with `value` as its audiences shows to `audience`. */
export function shownTo(value: unknown, audience: string | null | undefined): boolean {
  const list = audiencesOf(value);
  return list.length === 0 || (!!audience && list.includes(audience));
}
