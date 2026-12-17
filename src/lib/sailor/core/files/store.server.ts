// Storing an uploaded file: check it, skip it if the same bytes are already
// stored, put it in storage and record it in the files table. The admin's
// upload and the public `uploadFile` helper both come through here.

import { createHash } from 'crypto';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.server';
import { files as filesTable } from '$sailor/generated/schema';
import type { File as FileType } from '$sailor/generated/types';
import { getSettings, parseFileSize } from '../settings/index';
import { StorageProviderFactory } from '../services/storage-provider.server';
import { ImageProcessor } from '../services/image.server';
import { generateUUID } from '../utils/common';
import { detectImageFormatFromBytes, validateFile } from './file.server';
import { readImageDimensions } from './dimensions.server';

export interface UploadOptions {
  alt?: string;
  title?: string;
  description?: string;
  /** Overrides the size limit from settings, in bytes. */
  maxSize?: number;
  /** Overrides the accepted types from settings, e.g. `image/*`. */
  accept?: string;
  created_at?: Date;
  /** The uploading user's id. */
  author?: string | null;
}

/** The largest upload the settings allow, in bytes. */
export async function maxUploadBytes(): Promise<number> {
  return parseFileSize((await getSettings()).storage.upload.maxFileSize);
}

/** SHA-256 of the file's bytes, hex: how a re-upload of the same file is recognized. */
export async function hashFile(file: File): Promise<string> {
  return createHash('sha256')
    .update(new Uint8Array(await file.arrayBuffer()))
    .digest('hex');
}

/** Throw if `file` is too big, of a type not accepted, or an image format we can't process. */
export async function checkUpload(
  file: File,
  limits: Pick<UploadOptions, 'maxSize' | 'accept'> = {}
): Promise<void> {
  const { upload } = (await getSettings()).storage;
  const error = validateFile(file, {
    maxSize: limits.maxSize || (await maxUploadBytes()),
    accept: limits.accept || upload.allowedTypes.join(',')
  });
  if (error) throw new Error(error);

  if (file.type.startsWith('image/')) {
    const format = detectImageFormatFromBytes(
      new Uint8Array(await file.slice(0, 32).arrayBuffer())
    );
    const name = format === 'jxl' ? 'JPEG XL' : format === 'heic' ? 'HEIC/HEIF' : null;
    if (name) {
      throw new Error(
        `"${file.name}" is a ${name} file (despite its extension). Please convert to JPEG, PNG, or WebP before uploading.`
      );
    }
  }
}

/**
 * Store `file` and return its files row. When the same bytes are already
 * stored, returns that row instead, with any alt, title or description given
 * applied to it.
 */
export async function storeUpload(file: File, options: UploadOptions = {}): Promise<FileType> {
  await checkUpload(file, options);
  const hash = await hashFile(file);
  const { alt, title, description } = options;

  const [existing] = await db.select().from(filesTable).where(eq(filesTable.hash, hash)).limit(1);
  if (existing) {
    if (!alt && !title && !description) return existing;
    const changes = {
      alt: alt || existing.alt,
      title: title || existing.title,
      description: description || existing.description,
      updated_at: new Date()
    };
    await db.update(filesTable).set(changes).where(eq(filesTable.id, existing.id));
    return { ...existing, ...changes };
  }

  const stored = await (await StorageProviderFactory.getProvider()).uploadFile(file);
  const row = {
    id: generateUUID(),
    name: file.name,
    mime_type: file.type,
    size: file.size,
    path: stored.path,
    url: stored.url,
    hash,
    ...(await readImageDimensions(new Uint8Array(await file.arrayBuffer()), file.type)),
    alt: alt || null,
    title: title || null,
    description: description || null,
    author: options.author || null,
    created_at: options.created_at || new Date(),
    updated_at: new Date()
  };
  await db.insert(filesTable).values(row);

  // Responsive variants are made in the background, so the first page view
  // finds them ready; a failure only costs that head start
  if (row.mime_type.startsWith('image/')) {
    void ImageProcessor.prewarmImageVariants(row).catch((err) => {
      console.warn(
        `prewarm dispatch failed for ${row.name}:`,
        err instanceof Error ? err.message : err
      );
    });
  }

  return row as FileType;
}
