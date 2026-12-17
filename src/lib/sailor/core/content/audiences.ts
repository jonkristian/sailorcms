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

/**
 * The blocks and groups `audience` sees, for sites that pick the side on the server
 * (`resolveAudience` in `handleSailorHooks`): the rest are left out, groups with their
 * blocks. What's left all shows, so its audiences are cleared and anchors render as
 * plain ids.
 *
 * @example
 * ```ts
 * const tree = visibleBlocks(page.blocks, event.locals.audience);
 * ```
 */
export function visibleBlocks<T extends { audiences?: unknown }>(
  nodes: T[] | null | undefined,
  audience: string | null | undefined
): T[] {
  const out: T[] = [];
  for (const node of nodes ?? []) {
    if (!shownTo(node.audiences, audience)) continue;
    const { _type, blocks } = node as { _type?: unknown; blocks?: unknown };
    out.push({
      ...node,
      audiences: null,
      ...(_type === 'group' && Array.isArray(blocks)
        ? { blocks: visibleBlocks(blocks, audience) }
        : {})
    });
  }
  return out;
}
