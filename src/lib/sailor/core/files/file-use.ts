// Client-safe: what one use of a file (a pick in a file field) sets for
// itself, on top of the file. Stored on the field's child row, so it lives
// and goes with that row.

import { normalizeImageEdits, type ImageEditRect } from './image-edits';

/**
 * A crop for one use, in fractions of the file's current (edited) image.
 * `ratio` is the field's aspect it was made for, so a template change to the
 * aspect can be told apart from a crop that still fits.
 */
export interface UsageCrop extends ImageEditRect {
  ratio?: number;
}

/** A file field value item that carries settings of its own. */
export interface FileUse {
  id: string;
  crop?: UsageCrop | null;
  alt_override?: string | null;
}

/** An item in a file field's value: a plain id, or an id with settings. */
export type FileValueItem = string | FileUse;

/** A field's per-use crop option. `aspectRatio` locks the crop to that shape. */
export interface CropOption {
  aspectRatio?: number;
}

// `items` is an array field's row definition on other field types, so any object
type FileFieldLike = { items?: object; file?: object };

const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const round = (n: number) => Math.round(n * 1e5) / 1e5;

/** The field's `crop` option, or null when the field takes no per-use crop. */
export function cropOption(field: FileFieldLike | null | undefined): CropOption | null {
  const crop = ((field?.items ?? field?.file) as { crop?: unknown } | undefined)?.crop;
  if (crop === true) return {};
  if (!crop || typeof crop !== 'object') return null;
  const ratio = (crop as { aspectRatio?: unknown }).aspectRatio;
  return isNum(ratio) && ratio > 0 ? { aspectRatio: ratio } : {};
}

/** Validate a crop from an untrusted source; null when malformed or a no-op. */
export function normalizeUsageCrop(input: unknown): UsageCrop | null {
  const crop = normalizeImageEdits({ crop: input }).crop;
  if (!crop) return null;
  const ratio = (input as { ratio?: unknown }).ratio;
  return isNum(ratio) && ratio > 0 ? { ...crop, ratio: round(ratio) } : crop;
}

/** Read the `crop` column. Tolerates null and malformed JSON. */
export function parseUsageCrop(value: string | null | undefined): UsageCrop | null {
  if (!value) return null;
  try {
    return normalizeUsageCrop(JSON.parse(value));
  } catch {
    return null;
  }
}

export function serializeUsageCrop(crop: UsageCrop | null | undefined): string | null {
  const normalized = crop ? normalizeUsageCrop(crop) : null;
  return normalized ? JSON.stringify(normalized) : null;
}

/**
 * Whether a stored crop still applies under the field's option: the field
 * takes crops, and a locked aspect is the one the crop was made for.
 */
export function cropFits(crop: UsageCrop | null | undefined, option: CropOption | null): boolean {
  if (!crop || !option) return false;
  if (!option.aspectRatio) return true;
  return !!crop.ratio && Math.abs(crop.ratio - option.aspectRatio) < 1e-3;
}

/** The file id of a value item. */
export function fileUseId(item: unknown): string | null {
  const id = item && typeof item === 'object' && 'id' in item ? item.id : item;
  if (typeof id === 'number') return String(id);
  return typeof id === 'string' && id ? id : null;
}

/** A file field's value as a list of items, whatever shape it arrived in. */
export function fileValueItems(value: unknown): FileValueItem[] {
  const list = Array.isArray(value) ? value : value ? [value] : [];
  return list.filter((item): item is FileValueItem => fileUseId(item) !== null);
}

/** `crop` URL parameter: `x,y,width,height` in fractions. */
export function formatCropParam(crop: ImageEditRect): string {
  return [crop.x, crop.y, crop.width, crop.height].map(round).join(',');
}

/** Parse a `crop` URL parameter; undefined when absent, malformed or a no-op. */
export function parseCropParam(value: string | null | undefined): ImageEditRect | undefined {
  if (!value) return undefined;
  const [x, y, width, height] = value.split(',').map(Number);
  return normalizeImageEdits({ crop: { x, y, width, height } }).crop;
}

/**
 * A submitted use, as the writer takes it. A setting left out keeps what the
 * row has, so a plain id never clears a crop another editor set; `null`
 * clears it.
 */
export interface FileUseInput {
  id: string;
  crop?: string | null;
  alt_override?: string | null;
}

/**
 * Submitted file field value to uses, deduplicated by file in order. With
 * the field's crop `option`, a crop sent without a ratio is taken as made
 * for the field's locked one.
 */
export function fileUsesInput(raw: unknown, option: CropOption | null = null): FileUseInput[] {
  let value = raw;
  if (typeof value === 'string' && /^\s*[[{]/.test(value)) {
    try {
      value = JSON.parse(value);
    } catch {
      // A plain string id
    }
  }
  const seen = new Set<string>();
  const out: FileUseInput[] = [];
  for (const item of fileValueItems(value)) {
    const id = fileUseId(item)!;
    if (seen.has(id)) continue;
    seen.add(id);
    const use: FileUseInput = { id };
    if (typeof item === 'object') {
      if ('crop' in item) {
        const crop = normalizeUsageCrop(item.crop);
        use.crop = serializeUsageCrop(
          crop && !crop.ratio && option?.aspectRatio ? { ...crop, ratio: option.aspectRatio } : crop
        );
      }
      if ('alt_override' in item) {
        const alt = typeof item.alt_override === 'string' ? item.alt_override.trim() : '';
        use.alt_override = alt || null;
      }
    }
    out.push(use);
  }
  return out;
}
