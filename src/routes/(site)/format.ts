/** A date as the site's language writes it, e.g. "1 December 2026". */
export function formatDate(value: string | number | Date | null | undefined, lang?: string) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(lang || undefined, { dateStyle: 'long' }).format(date);
}

/** The ISO form, for `<time datetime>`. */
export function isoDate(value: string | number | Date | null | undefined) {
  if (!value) return undefined;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}
