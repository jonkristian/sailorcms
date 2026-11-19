// Client-safe: the image edit model shared by the editor UI and the server
// that renders it. No Node.js imports.

/** A rectangle in fractions (0..1) of the image it applies to. */
export interface ImageEditRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A point in fractions (0..1) of the image it applies to. */
export interface ImageEditPoint {
  x: number;
  y: number;
}

/**
 * Edits stored on a file. Pixel edits are rendered into a copy in this order,
 * each step working on the result of the one before:
 *
 * 1. `rotate` clockwise, after the EXIF orientation has been applied
 * 2. `flipH` (mirror left-right) and `flipV` (upside down)
 * 3. `crop`, in fractions of the rotated and flipped image
 *
 * `focus` changes no pixels. It is the point a layout keeps when it crops
 * the edited image to another shape, in fractions of the edited image.
 */
export interface ImageEdits {
  rotate?: 90 | 180 | 270;
  flipH?: boolean;
  flipV?: boolean;
  crop?: ImageEditRect;
  focus?: ImageEditPoint;
}

/** MIME types the renderer can re-encode without changing format. */
export const EDITABLE_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];

export function isEditableImage(mimeType: string | null | undefined): boolean {
  return !!mimeType && EDITABLE_IMAGE_TYPES.includes(mimeType);
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
// Fractions are stored rounded so float noise from the editor does not
// produce a new render (and a new URL) for an identical crop.
const round = (n: number) => Math.round(n * 1e5) / 1e5;

/**
 * Validate and canonicalise edits from an untrusted source. Drops anything
 * malformed and every no-op (a full-image crop, a centred focus, a 0 or 360
 * rotation), so equal results always serialise the same way.
 */
export function normalizeImageEdits(input: unknown): ImageEdits {
  const out: ImageEdits = {};
  if (!input || typeof input !== 'object') return out;
  const raw = input as Record<string, any>;

  if (isNum(raw.rotate)) {
    const deg = (((Math.round(raw.rotate / 90) * 90) % 360) + 360) % 360;
    if (deg) out.rotate = deg as 90 | 180 | 270;
  }
  if (raw.flipH === true) out.flipH = true;
  if (raw.flipV === true) out.flipV = true;

  const c = raw.crop;
  if (c && [c.x, c.y, c.width, c.height].every(isNum)) {
    const x = round(clamp01(c.x));
    const y = round(clamp01(c.y));
    const width = round(Math.min(clamp01(c.width), 1 - x));
    const height = round(Math.min(clamp01(c.height), 1 - y));
    const full = x === 0 && y === 0 && width === 1 && height === 1;
    if (width > 0 && height > 0 && !full) out.crop = { x, y, width, height };
  }

  const f = raw.focus;
  if (f && isNum(f.x) && isNum(f.y)) {
    const x = round(clamp01(f.x));
    const y = round(clamp01(f.y));
    if (x !== 0.5 || y !== 0.5) out.focus = { x, y };
  }

  return out;
}

/** Whether the edits change pixels, so the file needs a rendered copy. */
export function hasPixelEdits(edits: ImageEdits): boolean {
  return !!(edits.rotate || edits.flipH || edits.flipV || edits.crop);
}

/** Read the `edits` column. Tolerates null and malformed JSON. */
export function parseImageEdits(value: string | null | undefined): ImageEdits {
  if (!value) return {};
  try {
    return normalizeImageEdits(JSON.parse(value));
  } catch {
    return {};
  }
}

/** Value for the `edits` column: null when there is nothing to store. */
export function serializeImageEdits(edits: ImageEdits): string | null {
  return Object.keys(edits).length > 0 ? JSON.stringify(edits) : null;
}

/**
 * Whether a focal point affects a transform. It only moves the window of a
 * cover crop, which needs both dimensions; anything else keeps the whole
 * image, so sending a focus would only split the cache.
 */
export function focusApplies(options: {
  width?: number;
  height?: number;
  resize?: string;
}): boolean {
  return !!(options.width && options.height && (options.resize ?? 'cover') === 'cover');
}

/** `focus` URL parameter: `x,y` in fractions. */
export function formatFocusParam(focus: ImageEditPoint): string {
  return `${round(focus.x)},${round(focus.y)}`;
}

/** Parse a `focus` URL parameter; undefined when absent or malformed. */
export function parseFocusParam(value: string | null | undefined): ImageEditPoint | undefined {
  if (!value) return undefined;
  const [x, y] = value.split(',').map(Number);
  if (!isNum(x) || !isNum(y)) return undefined;
  return { x: clamp01(x), y: clamp01(y) };
}

/** The focal point stored on a file object, if it carries one. */
export function focusOf(file: unknown): ImageEditPoint | undefined {
  const edits = (file as { edits?: unknown } | null)?.edits;
  return typeof edits === 'string' ? parseImageEdits(edits).focus : undefined;
}

/** A rendered copy that a later edit replaced. */
export interface ImageCopyRef {
  path: string;
  url: string;
}

/** Read the `previous_copies` column. Tolerates null and malformed JSON. */
export function parsePreviousCopies(value: string | null | undefined): ImageCopyRef[] {
  if (!value) return [];
  try {
    const list = JSON.parse(value);
    return Array.isArray(list)
      ? list.filter((c) => typeof c?.path === 'string' && typeof c?.url === 'string')
      : [];
  } catch {
    return [];
  }
}
