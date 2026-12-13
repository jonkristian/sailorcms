/**
 * Utility functions for displaying content in the CMS
 */

/** Named entities worth decoding for a preview; `&amp;` is handled separately. */
const ENTITIES: Record<string, string> = {
  nbsp: ' ',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'"
};

/**
 * Plain-text rendering of a value that may hold rich text, for previews.
 *
 * Tags collapse to a space rather than to nothing, or `<p>A</p><p>B</p>` reads
 * as "AB". Entities are decoded because the result is rendered as text, so
 * `&amp;` would otherwise be visible as-is.
 */
export function stripHtml(value: string): string {
  return (
    value
      .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&(nbsp|lt|gt|quot|apos);/g, (_match, name: string) => ENTITIES[name])
      .replace(/&#0*39;/g, "'")
      // Last, or `&amp;lt;` would decode twice and come out as `<`.
      .replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

/**
 * A title as plain text, for lists, cards, headers and tabs: a title field may allow
 * marks (`<em>`), which only the editor and the site should render.
 */
export function plainTitle<T extends string | null | undefined>(value: T): T {
  if (!value || !/[<&]/.test(value)) return value;
  // Marks sit inside words (`<em>bygge</em>s`), so they go without the space other tags leave
  const unmarked = value.replace(
    /<\/?(em|strong|b|i|u|s|mark|span|a|sup|sub|code|small)\b[^>]*>/gi,
    ''
  );
  return stripHtml(unmarked) as T;
}

/**
 * Get the display title for an item based on the template's titleField option
 * @param item - The item to get the title for
 * @param template - The template definition (block, collection, or global)
 * @returns The display title string
 */
export function getDisplayTitle(item: any, template: any): string {
  if (!item) return 'Untitled';

  // Use the configured titleField from template options
  const titleField = template?.options?.titleField;
  if (titleField && item[titleField]) {
    const value = item[titleField];

    // Rich text reads as its first heading or paragraph, so a heading doesn't run into
    // the text under it
    if (typeof value === 'string' && value.includes('<')) {
      const stripped =
        value
          .split(/<\/(?:p|h[1-6]|li|blockquote|div|pre)>/i)
          .map((part) => plainTitle(part))
          .find(Boolean) ?? '';
      return stripped.length > 50 ? stripped.substring(0, 50) + '...' : stripped;
    }

    return plainTitle(String(value));
  }

  // Fallback chain for backward compatibility
  if (item.title) return plainTitle(String(item.title));
  if (item.name) return plainTitle(String(item.name));

  // Find first string-like field as last resort
  const fields = template?.fields || {};
  for (const [key, field] of Object.entries(fields)) {
    const fieldDef = field as any;
    if (fieldDef?.type === 'string' && item[key]) {
      return plainTitle(String(item[key]));
    }
  }

  return 'Untitled';
}

/**
 * Get a truncated version of the display title for compact views
 * @param item - The item to get the title for
 * @param template - The template definition
 * @param maxLength - Maximum length (default: 30)
 * @returns Truncated title string
 */
export function getCompactTitle(item: any, template: any, maxLength: number = 30): string {
  const title = getDisplayTitle(item, template);
  return title.length > maxLength ? title.substring(0, maxLength) + '...' : title;
}

/**
 * A field's label for the admin: its `label`, else the `title` core fields and older
 * templates use, else the key with a capital first letter.
 */
export function fieldLabel(key: string, field: { label?: string; title?: string } | undefined) {
  return field?.label || field?.title || key.charAt(0).toUpperCase() + key.slice(1);
}
