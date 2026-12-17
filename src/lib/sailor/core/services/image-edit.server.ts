import { readFile } from 'fs/promises';
import { existsSync } from 'fs';
import { join, extname, basename } from 'path';
import sharp, { type Sharp } from 'sharp';
import { eq } from 'drizzle-orm';
import { db } from 'sailorcms/core/db/index.server';
import { files as filesTable } from '$sailor/generated/schema';
import { getSettings } from 'sailorcms/core/settings/index';
import { generateUUID } from 'sailorcms/core/utils/common';
import { log } from 'sailorcms/core/utils/logger';
import { StorageProviderFactory } from './storage-provider.server';
import { ImageProcessor } from './image.server';
import { TagService } from './tag.server';
import { readImageDimensions } from '../files/dimensions.server';
import {
  hasPixelEdits,
  isEditableImage,
  normalizeImageEdits,
  parsePreviousCopies,
  renderedCopyName,
  serializeImageEdits,
  type ImageEdits
} from '../files/image-edits';

type FileRow = typeof filesTable.$inferSelect;

/**
 * Non-destructive image editing. The upload is never changed: edits are
 * rendered into a new blob that `path`/`url` point at, while
 * `original_path`/`original_url` keep the upload so every later edit starts
 * from it rather than from an already re-encoded copy.
 *
 * The rendered copy gets a fresh filename, so its URL, and every cached
 * variant keyed by that URL, is new. Nothing downstream (transform services,
 * CDNs, browsers) can serve a stale edit.
 *
 * A copy replaced by a later edit is kept, listed in `previous_copies`:
 * its URL may have been copied out (rich text saved before images carried
 * a file id, a shared link, a cached social preview) and would otherwise
 * break. Purging the file removes them with it.
 */
export class ImageEditService {
  /** Render pixel edits onto `source`, re-encoding in its own format. */
  static async render(source: Buffer, edits: ImageEdits, mimeType: string): Promise<Buffer> {
    // Each step runs as its own pass over raw pixels: sharp applies at most
    // one rotation per pipeline and orders operations itself, while the
    // editor defines rotate, then flip, then crop. Raw intermediates keep
    // the passes lossless, so the copy is encoded exactly once.
    let { data, info } = await sharp(source, { failOn: 'none' })
      .autoOrient()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const pass = async (fn: (img: Sharp) => Sharp) => {
      const raw = { width: info.width, height: info.height, channels: info.channels };
      ({ data, info } = await fn(sharp(data, { raw })).raw().toBuffer({ resolveWithObject: true }));
    };

    if (edits.rotate) await pass((img) => img.rotate(edits.rotate));
    if (edits.flipH || edits.flipV) {
      await pass((img) => {
        if (edits.flipV) img = img.flip();
        if (edits.flipH) img = img.flop();
        return img;
      });
    }

    let out = sharp(data, {
      raw: { width: info.width, height: info.height, channels: info.channels }
    });
    if (edits.crop) {
      const left = Math.min(info.width - 1, Math.round(edits.crop.x * info.width));
      const top = Math.min(info.height - 1, Math.round(edits.crop.y * info.height));
      out = out.extract({
        left,
        top,
        width: Math.max(1, Math.min(info.width - left, Math.round(edits.crop.width * info.width))),
        height: Math.max(
          1,
          Math.min(info.height - top, Math.round(edits.crop.height * info.height))
        )
      });
    }

    // Sharp converts to sRGB on the first pass, so the copy is plain sRGB
    // whatever profile the upload carried, like every variant already is.
    switch (mimeType) {
      case 'image/jpeg':
        return out.jpeg({ quality: 92, mozjpeg: true }).toBuffer();
      case 'image/png':
        return out.png().toBuffer();
      case 'image/webp':
        return out.webp({ quality: 92 }).toBuffer();
      case 'image/avif':
        return out.avif({ quality: 80 }).toBuffer();
      default:
        throw new Error(`Cannot edit ${mimeType} images`);
    }
  }

  /** Read a stored blob: a local file (full or upload-dir-relative path) or a URL. */
  static async readSource(path: string | null, url: string | null): Promise<Buffer> {
    if (path) {
      const settings = await getSettings();
      const uploadDir = settings.storage?.providers?.local?.uploadDir;
      for (const candidate of [path, uploadDir ? join(uploadDir, path) : null]) {
        if (candidate && existsSync(candidate)) return readFile(candidate);
      }
    }
    if (url?.startsWith('http')) {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Could not fetch image (${response.status}): ${url}`);
      }
      return Buffer.from(await response.arrayBuffer());
    }
    throw new Error(`Image source not found: ${path ?? url}`);
  }

  private static async upload(buffer: Buffer, name: string, mimeType: string) {
    const provider = await StorageProviderFactory.getProvider();
    return provider.uploadFile(new File([new Uint8Array(buffer)], name, { type: mimeType }));
  }

  private static prewarm(row: { path: string; url: string }) {
    void ImageProcessor.prewarmImageVariants(row).catch((error) =>
      log.warn('Prewarm after image edit failed', { path: row.path, error })
    );
  }

  /**
   * Apply `edits` to a file, replacing whatever edits it had. Empty edits
   * reset it to the upload. Returns the updated row.
   */
  static async save(file: FileRow, input: unknown): Promise<FileRow> {
    if (!isEditableImage(file.mime_type)) {
      throw new Error(`Cannot edit ${file.mime_type} files`);
    }
    const edits = normalizeImageEdits(input);
    // A file paired by a storage scan has a rendered copy but no edits, so
    // resetting it still has work to do
    const resetsCopy = !hasPixelEdits(edits) && !!file.original_path;
    if (serializeImageEdits(edits) === (file.edits ?? null) && !resetsCopy) return file;
    const originalPath = file.original_path ?? file.path;
    const originalUrl = file.original_url ?? file.url;
    const previous = { path: file.path, url: file.url };

    let update: Partial<FileRow>;
    if (hasPixelEdits(edits)) {
      const source = await this.readSource(originalPath, originalUrl);
      const rendered = await this.render(source, edits, file.mime_type);
      const uploaded = await this.upload(rendered, renderedCopyName(originalPath), file.mime_type);
      update = {
        path: uploaded.path,
        url: uploaded.url,
        size: rendered.length,
        ...(await readImageDimensions(rendered, file.mime_type)),
        original_path: originalPath,
        original_url: originalUrl
      };
    } else if (file.original_path) {
      // Back to the upload. Its size was not kept, so read it once.
      const source = await this.readSource(originalPath, originalUrl);
      update = {
        path: originalPath,
        url: originalUrl,
        size: source.length,
        ...(await readImageDimensions(source, file.mime_type)),
        original_path: null,
        original_url: null
      };
    } else {
      update = {};
    }

    // The rendered copy being replaced is kept, see the class comment.
    const copies = parsePreviousCopies(file.previous_copies);
    if (file.original_path && update.path && update.path !== previous.path) {
      copies.push(previous);
    }

    await db
      .update(filesTable)
      .set({
        ...update,
        edits: serializeImageEdits(edits),
        previous_copies: copies.length > 0 ? JSON.stringify(copies) : null,
        updated_at: new Date()
      })
      .where(eq(filesTable.id, file.id));
    // Always: a focus change alone alters which crop a variant gets.
    try {
      await ImageProcessor.purgeVariantsForFile(previous);
    } catch (error) {
      log.warn('Variant purge after image edit failed', { fileId: file.id, error });
    }

    const [updated] = await db.select().from(filesTable).where(eq(filesTable.id, file.id)).limit(1);
    this.prewarm(updated);
    return updated;
  }

  /**
   * Create a new file from `file`'s upload with `edits` applied. The copy
   * gets its own copy of the upload, so it can be re-edited or deleted
   * without touching the source file.
   */
  static async saveAsCopy(
    file: FileRow,
    input: unknown,
    authorId: string | null
  ): Promise<FileRow> {
    if (!isEditableImage(file.mime_type)) {
      throw new Error(`Cannot edit ${file.mime_type} files`);
    }
    const edits = normalizeImageEdits(input);
    const source = await this.readSource(
      file.original_path ?? file.path,
      file.original_url ?? file.url
    );
    const ext = extname(file.name);
    const name = `${basename(file.name, ext)} (copy)${ext}`;

    const original = await this.upload(source, name, file.mime_type);
    let current = {
      path: original.path,
      url: original.url,
      size: source.length,
      ...(await readImageDimensions(source, file.mime_type))
    };
    let originalRef: { original_path: string | null; original_url: string | null } = {
      original_path: null,
      original_url: null
    };
    if (hasPixelEdits(edits)) {
      const rendered = await this.render(source, edits, file.mime_type);
      const uploaded = await this.upload(rendered, renderedCopyName(original.path), file.mime_type);
      current = {
        path: uploaded.path,
        url: uploaded.url,
        size: rendered.length,
        ...(await readImageDimensions(rendered, file.mime_type))
      };
      originalRef = { original_path: original.path, original_url: original.url };
    }

    const now = new Date();
    const row = {
      id: generateUUID(),
      name,
      mime_type: file.mime_type,
      ...current,
      ...originalRef,
      edits: serializeImageEdits(edits),
      // No hash: upload deduplication should keep finding the source file.
      hash: null,
      alt: file.alt,
      title: file.title,
      description: file.description,
      author: authorId,
      created_at: now,
      updated_at: now
    };
    await db.insert(filesTable).values(row);

    const tags = await TagService.getTagsForEntity('file', file.id);
    if (tags.length > 0) {
      await TagService.tagEntity(
        'file',
        row.id,
        tags.map((t) => t.name)
      );
    }

    const [created] = await db.select().from(filesTable).where(eq(filesTable.id, row.id)).limit(1);
    this.prewarm(created);
    return created;
  }
}
