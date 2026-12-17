// Image pixel size for the files table's `width` / `height` columns.

import sharp from 'sharp';

export interface ImageDimensions {
  width: number | null;
  height: number | null;
}

const NONE: ImageDimensions = { width: null, height: null };

/**
 * Width and height of an image as it displays: EXIF orientations 5-8 swap
 * the two. Reads the header only. Never throws: a file sharp can't read gets
 * nulls, so a bad header never blocks an upload.
 */
export async function readImageDimensions(
  source: Buffer | Uint8Array,
  mimeType: string | null | undefined
): Promise<ImageDimensions> {
  if (!mimeType?.startsWith('image/')) return NONE;
  try {
    const { width, height, orientation } = await sharp(source, { failOn: 'none' }).metadata();
    if (!width || !height) return NONE;
    return orientation && orientation >= 5 ? { width: height, height: width } : { width, height };
  } catch {
    return NONE;
  }
}
