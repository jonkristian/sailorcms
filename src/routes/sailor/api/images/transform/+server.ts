import { error, isHttpError, isRedirect, type RequestHandler } from '@sveltejs/kit';
import { ImageProcessor } from 'sailorcms/core/services/image.server';
import { getSettings } from 'sailorcms/core/settings/index';
import { S3StorageService } from 'sailorcms/core/services/storage-s3.server';
import { getFileObject } from 'sailorcms/utils/files/server';
import { log } from 'sailorcms/core/utils/logger';
import { focusApplies, focusOf, parseFocusParam } from 'sailorcms/core/files/image-edits';
import { parseCropParam } from 'sailorcms/core/files/file-use';

function isVector(file: { mime_type?: string | null; path?: string | null }): boolean {
  return file.mime_type === 'image/svg+xml' || /\.svg$/i.test(file.path ?? '');
}

export const GET: RequestHandler = async ({ url }) => {
  try {
    // Parse query parameters
    const fileId = url.searchParams.get('id');
    const imagePath = url.searchParams.get('path');
    const width = url.searchParams.get('width')
      ? parseInt(url.searchParams.get('width')!)
      : undefined;
    const height = url.searchParams.get('height')
      ? parseInt(url.searchParams.get('height')!)
      : undefined;
    const quality = url.searchParams.get('quality')
      ? parseInt(url.searchParams.get('quality')!)
      : undefined;
    // `?? undefined`, not a bare cast: `get()` returns null when the parameter
    // is absent, and null does not trigger a destructuring default downstream.
    const format = (url.searchParams.get('format') as 'webp' | 'jpg' | 'png' | null) ?? undefined;
    const resize =
      (url.searchParams.get('resize') as
        'cover' | 'contain' | 'fill' | 'inside' | 'outside' | undefined) || 'cover';
    const position = url.searchParams.get('position') || undefined;
    const transform = url.searchParams.get('transform') !== 'false'; // Default to true unless explicitly set to false
    let focus = parseFocusParam(url.searchParams.get('focus'));
    // A use's own crop: cut first, then resize. The focal point belongs to the
    // whole image, so it does not apply inside a crop.
    const crop = parseCropParam(url.searchParams.get('crop'));

    // Require either id or path parameter
    if (!fileId && !imagePath) {
      throw error(400, 'Either id or path parameter is required');
    }

    // Validate parameters against settings
    const settings = await getSettings();
    const redirectMaxAge = settings.cache?.redirectMaxAge ?? 300;
    const maxWidth = settings.storage.images.maxWidth || 2560;
    const maxHeight = settings.storage.images.maxHeight || 2560;

    // Check if requested size is within allowed limits
    if (width && width > maxWidth) {
      throw error(400, `Image width exceeds maximum allowed width of ${maxWidth}px`);
    }
    if (height && height > maxHeight) {
      throw error(400, `Image height exceeds maximum allowed height of ${maxHeight}px`);
    }

    // Handle file IDs, local paths, S3 keys, and full URLs
    let fullImagePath: string;
    // Set when the URL names a file by id. Such a URL outlives edits to the
    // file, so its responses must not be cached as immutable.
    let fileUrl: string | null = null;
    // An SVG is served as it is: resizing or converting it would only rasterise it
    let vector = !!imagePath && /\.svg$/i.test(imagePath.split('?')[0]);

    if (fileId) {
      // Handle file ID parameter - always resolve via utility
      try {
        const file = await getFileObject(fileId);
        if (!file) {
          throw error(404, 'File not found');
        }
        // The row is loaded anyway, so an id URL gets the stored focal point
        // even when the caller did not pass one.
        focus ??= focusOf(file);
        fileUrl = file.url || null;
        vector = isVector(file);
        fullImagePath = ImageProcessor.sourceOf(file) ?? '';
      } catch (err) {
        log.error('Failed to resolve file ID', { fileId, error: err });
        throw error(404, 'File not found');
      }
    } else if (imagePath) {
      // Handle path parameter - support various path formats
      // Check if this looks like a file ID (UUID format) for backward compatibility
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (uuidRegex.test(imagePath)) {
        // It's a file ID, resolve it to a file path
        try {
          const file = await getFileObject(imagePath);
          if (!file) {
            throw error(404, 'File not found');
          }
          focus ??= focusOf(file);
          fileUrl = file.url || null;
          vector = isVector(file);
          fullImagePath = ImageProcessor.sourceOf(file) ?? '';
        } catch (err) {
          log.error('Failed to resolve file ID via path', { imagePath, error: err });
          throw error(404, 'File not found');
        }
      } else if (imagePath.startsWith('http')) {
        // It's already a full URL (external or absolute URLs)
        fullImagePath = imagePath;
      } else if (imagePath.startsWith('/') || settings.storage.provider === 'local') {
        // It's a local path
        fullImagePath = imagePath.startsWith('/')
          ? imagePath.substring(1) // Remove leading slash
          : `${settings.storage.providers?.local?.uploadDir || 'uploads'}/${imagePath}`;
      } else {
        // It's likely an S3/R2 key, generate the full URL
        try {
          fullImagePath = await S3StorageService.generatePublicUrl(imagePath);
        } catch (err) {
          log.error('Failed to generate S3 URL for key', { imagePath, error: err });
          throw error(404, 'Image not found');
        }
      }
    } else {
      throw error(400, 'Either id or path parameter is required');
    }

    // If transformation is disabled, just redirect to the resolved URL. By
    // id that is the file's current URL, re-resolved once the pointer
    // expires so it follows edits; rich text images use this form.
    if ((!transform || vector) && fileUrl) {
      return new Response(null, {
        status: 302,
        headers: { Location: fileUrl, 'Cache-Control': `public, max-age=${redirectMaxAge}` }
      });
    }
    if ((!transform || vector) && fullImagePath.startsWith('http')) {
      return Response.redirect(fullImagePath, 302);
    }
    if (vector && imagePath?.startsWith('/')) {
      return new Response(null, { status: 302, headers: { Location: imagePath } });
    }

    // Fast path: if this variant is already cached on the storage provider, 302 the browser
    // straight to the CDN / static URL so the bytes don't stream through Node. Falls back
    // to in-process generation only on cache miss.
    const transformOptions = {
      width,
      height,
      quality,
      format,
      resize,
      position,
      crop,
      // Dropped where it changes nothing, so it does not split the cache.
      focus: !crop && focus && focusApplies({ width, height, resize }) ? focus : undefined
    };
    const cachedUrl = await ImageProcessor.getCacheRedirectUrl(fullImagePath, transformOptions);
    if (cachedUrl) {
      return new Response(null, {
        status: 302,
        headers: {
          Location: cachedUrl,
          // The variant behind this redirect is immutable and cached for a
          // year; this governs only how long the pointer lives. Kept short by
          // default so a cache wipe made outside the CMS recovers on its own,
          // since a browser holding this redirect will not consult the origin
          // again until it expires. Raise `cache.redirectMaxAge` when nothing
          // wipes the cache out of band.
          'Cache-Control': `public, max-age=${redirectMaxAge}`
        }
      });
    }

    // Process image with caching
    const processed = await ImageProcessor.getProcessedImage(fullImagePath, transformOptions);

    // Return processed image using SvelteKit's Response
    return new Response(processed.buffer as unknown as ArrayBuffer, {
      headers: {
        'Content-Type': processed.mimeType,
        'Content-Length': processed.size.toString(),
        // A path URL names immutable bytes (edits get a new path). An id URL
        // does not, so it gets the redirect's lifetime instead of a year.
        'Cache-Control': fileUrl ? `public, max-age=${redirectMaxAge}` : 'public, max-age=31536000',
        ETag: `"${processed.size}"` // Simple ETag
      }
    });
  } catch (err) {
    // The 400s and 404s this handler raises are deliberate responses. The old
    // check tested `err instanceof Response`, which an `error()` never is —
    // it throws an `HttpError` — so every "File not found" left here as a 500.
    if (isHttpError(err) || isRedirect(err)) throw err;

    // Log concise error messages
    const errorMessage = err instanceof Error ? err.message : 'Image processing failed';
    if (errorMessage.includes('Input file is missing') || errorMessage.includes('ENOENT')) {
      log.error(`Image not found: ${errorMessage.split(':').pop()?.trim()}`);
    } else {
      log.error('Image transformation failed', { error: errorMessage });
    }

    throw error(500, `Image transformation failed: ${errorMessage}`);
  }
};
