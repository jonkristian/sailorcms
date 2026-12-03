/**
 * Generates a UUID using the browser's built-in crypto.randomUUID()
 * This is the modern standard for UUID generation
 */
export function generateUUID(): string {
  // Use browser's built-in crypto.randomUUID() if available
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }

  // Fallback for older browsers or environments without crypto.randomUUID
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Safely parses JSON with error handling
 */
export function safeJsonParse<T = any>(jsonString: string | null | undefined, fallback: T): T {
  if (!jsonString) return fallback;

  try {
    return JSON.parse(jsonString);
  } catch (error) {
    console.warn('Failed to parse JSON:', error);
    return fallback;
  }
}

/**
 * Safely stringifies JSON with error handling
 */
export function safeJsonStringify<T = any>(data: T, fallback: string = '{}'): string {
  try {
    return JSON.stringify(data);
  } catch (error) {
    console.warn('Failed to stringify JSON:', error);
    return fallback;
  }
}

/**
 * Updates an item in an array by ID
 */
export function updateItemInArray<T extends Record<string, any>>(
  items: T[],
  id: string,
  updates: Partial<T>
): T[] {
  return items.map((item) => (item.id === id ? { ...item, ...updates } : item));
}

/**
 * Removes an item from an array by ID
 */
export function removeItemFromArray<T extends Record<string, any>>(items: T[], id: string): T[] {
  return items.filter((item) => item.id !== id);
}

/**
 * Adds an item to an array
 */
export function addItemToArray<T>(items: T[], item: T): T[] {
  return [...items, item];
}

/**
 * Converts a string to a URL-friendly slug
 * @param text - The text to convert to a slug
 * @param options - Optional configuration for slug generation
 * @returns A URL-friendly slug string
 */
export function slugify(
  text: string,
  options: {
    separator?: string;
    lowercase?: boolean;
    removeStopWords?: boolean;
    maxLength?: number;
  } = {}
): string {
  const { separator = '-', lowercase = true, removeStopWords = false, maxLength = 60 } = options;

  if (!text) return '';

  // Common stop words to remove (if enabled)
  const stopWords = new Set([
    'a',
    'an',
    'and',
    'are',
    'as',
    'at',
    'be',
    'by',
    'for',
    'from',
    'has',
    'he',
    'in',
    'is',
    'it',
    'its',
    'of',
    'on',
    'that',
    'the',
    'to',
    'was',
    'will',
    'with'
  ]);

  // Transliterate letters that don't decompose under NFD (separate Unicode
  // letters, not letter+diacritic). Without this, \u00e6/\u00f8/\u0153/\u00df/etc. would be
  // stripped by the [^\w\s] pass below.
  const transliterations: Record<string, string> = {
    æ: 'ae',
    Æ: 'ae',
    ø: 'o',
    Ø: 'o',
    å: 'a',
    Å: 'a',
    œ: 'oe',
    Œ: 'oe',
    ß: 'ss',
    ð: 'd',
    Ð: 'd',
    þ: 'th',
    Þ: 'th',
    ł: 'l',
    Ł: 'l',
    đ: 'd',
    Đ: 'd'
  };

  // Convert to string and normalize
  let slug = String(text)
    .replace(
      /[\u00e6\u00c6\u00f8\u00d8\u00e5\u00c5\u0153\u0152\u00df\u00f0\u00d0\u00fe\u00de\u0142\u0141\u0111\u0110]/g,
      (ch) => transliterations[ch] ?? ch
    )
    // Normalize unicode characters (convert accented characters to ASCII)
    .normalize('NFD')
    // Remove diacritics (accents)
    .replace(/[\u0300-\u036f]/g, '')
    // Replace various separators with spaces
    .replace(/[_\-\s]+/g, ' ')
    // Remove special characters, keep alphanumeric and spaces
    .replace(/[^\w\s]/g, '')
    // Trim whitespace
    .trim();

  // Convert to lowercase if specified
  if (lowercase) {
    slug = slug.toLowerCase();
  }

  // Split into words
  let words = slug.split(/\s+/);

  // Remove stop words if enabled
  if (removeStopWords) {
    words = words.filter((word) => !stopWords.has(word.toLowerCase()));
  }

  // Filter out empty words
  words = words.filter((word) => word.length > 0);

  // Join with separator
  slug = words.join(separator);

  // Truncate if longer than maxLength
  if (maxLength && slug.length > maxLength) {
    slug = slug.substring(0, maxLength);
    // Don't cut in the middle of a word if possible
    const lastSeparatorIndex = slug.lastIndexOf(separator);
    if (lastSeparatorIndex > maxLength * 0.8) {
      slug = slug.substring(0, lastSeparatorIndex);
    }
  }

  // Remove trailing separator
  slug = slug.replace(new RegExp(`${separator}+$`), '');

  return slug;
}

/**
 * Creates a unique slug by appending a number if the slug already exists
 * @param baseSlug - The base slug to make unique
 * @param existingSlugs - Array of existing slugs to check against
 * @returns A unique slug
 */
export function makeUniqueSlug(baseSlug: string, existingSlugs: string[]): string {
  if (!existingSlugs.includes(baseSlug)) {
    return baseSlug;
  }

  let counter = 1;
  let uniqueSlug = `${baseSlug}-${counter}`;

  while (existingSlugs.includes(uniqueSlug)) {
    counter++;
    uniqueSlug = `${baseSlug}-${counter}`;
  }

  return uniqueSlug;
}

/**
 * Generates a slug from a title with uniqueness checking
 * @param title - The title to convert to a slug
 * @param existingSlugs - Array of existing slugs to check against
 * @param options - Slugify options
 * @returns A unique slug
 */
export function generateSlug(
  title: string,
  existingSlugs: string[] = [],
  options: {
    separator?: string;
    lowercase?: boolean;
    removeStopWords?: boolean;
    maxLength?: number;
  } = {}
): string {
  const baseSlug = slugify(title, options);
  return makeUniqueSlug(baseSlug, existingSlugs);
}

/**
 * Helper to parse JSON values or return original string
 * Useful for settings where values might be stored as JSON strings
 */
export function tryParseJson(value: string): any {
  try {
    const parsed = JSON.parse(value);
    // Return parsed value for non-string types, or if it's a complex object/array
    if (typeof parsed !== 'string' || parsed !== value) {
      return parsed;
    }
    return value;
  } catch {
    return value;
  }
}
