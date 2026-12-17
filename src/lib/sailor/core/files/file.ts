// Client-safe file utilities (no Node.js imports)

import { buildTransformUrl, type ImageTransformConfig } from './transform-provider';
import {
  focusApplies,
  formatFocusParam,
  type ImageEditPoint,
  type ImageEditRect
} from './image-edits';
import { formatCropParam } from './file-use';
import { settings as generatedSettings } from '$sailor/generated/settings';
import { getLocale } from '$sailor/i18n';

export type FileTransformOptions = {
  width?: number;
  height?: number;
  resize?: 'cover' | 'contain' | 'fill' | 'inside' | 'outside';
  /**
   * Crop anchor when `resize: 'cover'` is active. Maps directly to Sharp's
   * `resize.position`. Default is `centre` (centered crop) which can clip
   * heads in portraits — pass `'top'` for headshots, or `'attention'` /
   * `'entropy'` for content-aware crop.
   */
  position?:
    | 'top'
    | 'right top'
    | 'right'
    | 'right bottom'
    | 'bottom'
    | 'left bottom'
    | 'left'
    | 'left top'
    | 'center'
    | 'centre'
    | 'attention'
    | 'entropy';
  /**
   * Point to keep in view when `resize: 'cover'` crops to `width` x
   * `height`, in fractions of the image. Overrides `position`. `getImage()`
   * fills it in from a file object's stored focal point.
   */
  focus?: ImageEditPoint;
  /**
   * Region to cut before resizing, in fractions of the image: a file
   * field's per-use crop. `getImage()` fills it in from a file object.
   * Replaces the focal point, which applies to the whole image.
   */
  crop?: ImageEditRect;
  quality?: number;
  format?: 'jpg' | 'png' | 'webp';
  transform?: boolean;
};

export type FileType = {
  id: string;
  name: string;
  mime_type: string;
  size: number;
  path: string;
  url: string;
  hash?: string | null;
  /** Image pixel size as stored, orientation applied; null for other files. */
  width?: number | null;
  height?: number | null;
  /** Set on edited images: the upload that `path`/`url` were rendered from. */
  original_path?: string | null;
  original_url?: string | null;
  /** JSON `ImageEdits`; read with `parseImageEdits()`. */
  edits?: string | null;
  /** JSON `[{ path, url }]` of replaced edited copies, kept until purge. */
  previous_copies?: string | null;
  alt: string | null;
  title: string | null;
  description: string | null;
  created_at: Date;
  updated_at: Date;
};

export type FileListItem = {
  value: string; // file ID
  label: string; // file name
  url: string;
  type: 'image' | 'document' | 'spreadsheet' | 'presentation' | 'video' | 'other';
  size?: number;
  created_at?: Date;
};

/**
 * Transform provider config, as generated from `templates/settings.ts`.
 *
 * Read from the generated module rather than `getSettings()` because this runs
 * in the browser and `getSettings()` is async and reaches server-only code.
 * Which service resizes images is a build-time decision, so the database
 * override layer that `getSettings()` adds is not needed here.
 */
function imageTransformConfig(): ImageTransformConfig | undefined {
  return (generatedSettings as { storage?: { images?: { transform?: ImageTransformConfig } } })
    ?.storage?.images?.transform;
}

/**
 * A URL that serves a file by id: a short-lived redirect to its current URL.
 * Unlike `file.url` it keeps pointing at the file after the file is edited,
 * so it is the one to store wherever a URL outlives the page (rich text).
 */
export function getFileUrlById(fileId: string): string {
  return `/sailor/api/images/transform?id=${encodeURIComponent(fileId)}&transform=false`;
}

export function getFileUrl(
  path: string,
  options: FileTransformOptions = { transform: true }
): string {
  if (!path) {
    return '';
  }

  // For images with transformation enabled, always use the transform API
  if (options.transform && isImageFile(path)) {
    // A configured transform service takes the job instead, resizing at the
    // edge so there is no origin hop and no cold sharp cost. Returns null
    // when unset or half-configured, which is the default path below.
    // Transform services take no crop, so a cropped use stays on the endpoint.
    const serviceUrl = options.crop
      ? null
      : buildTransformUrl(path, options, imageTransformConfig());
    if (serviceUrl) return serviceUrl;

    const transformUrl = '/sailor/api/images/transform';
    const params = new URLSearchParams();

    // Pass the original path (could be local or cloud URL)
    params.append('path', path);
    if (options.width) params.append('width', options.width.toString());
    if (options.height) params.append('height', options.height.toString());
    if (options.resize) params.append('resize', options.resize);
    if (options.position) params.append('position', options.position);
    if (options.crop) params.append('crop', formatCropParam(options.crop));
    else if (options.focus && focusApplies(options)) {
      params.append('focus', formatFocusParam(options.focus));
    }
    if (options.quality) params.append('quality', options.quality.toString() || '80');
    if (options.format) params.append('format', options.format);

    return `${transformUrl}?${params.toString()}`;
  }

  // For non-images or when transformation is disabled
  if (path.startsWith('http')) {
    // Return cloud URLs directly
    return path;
  }

  // Handle local paths vs cloud storage keys
  if (path.startsWith('/')) {
    // Local absolute path
    return path;
  }

  // Check if this might be a cloud storage key
  // Cloud keys typically don't contain common local path indicators
  if (path.includes('/') && !path.startsWith('uploads/')) {
    // Looks like a cloud storage key (has folder structure but not uploads/)
    // For client-side, we'll need to use the transform API even without transformation
    // to properly resolve the URL
    const transformUrl = '/sailor/api/images/transform';
    const params = new URLSearchParams();
    params.append('path', path);
    params.append('transform', 'false');
    return `${transformUrl}?${params.toString()}`;
  }

  // Default to local upload path
  return `/uploads/${path}`;
}

export function isImageFile(path: string | null | undefined): boolean {
  if (!path) return false;

  const imageExtensions = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp'];
  const extension = path.split('.').pop()?.toLowerCase() ?? '';
  return imageExtensions.includes(extension);
}

/**
 * Convert mime type to display category using database mime_type as source of truth
 */
export function getFileTypeFromMime(
  mimeType: string | null | undefined
): 'image' | 'document' | 'spreadsheet' | 'presentation' | 'video' | 'other' {
  if (!mimeType) return 'other';

  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('video/')) return 'video';

  // Document types
  if (
    mimeType === 'application/pdf' ||
    mimeType.startsWith('application/msword') ||
    mimeType.startsWith('application/vnd.openxmlformats-officedocument.wordprocessingml') ||
    mimeType === 'text/plain' ||
    mimeType === 'application/rtf' ||
    mimeType.startsWith('application/vnd.oasis.opendocument.text')
  ) {
    return 'document';
  }

  // Spreadsheet types
  if (
    mimeType.startsWith('application/vnd.ms-excel') ||
    mimeType.startsWith('application/vnd.openxmlformats-officedocument.spreadsheetml') ||
    mimeType === 'text/csv' ||
    mimeType.startsWith('application/vnd.oasis.opendocument.spreadsheet')
  ) {
    return 'spreadsheet';
  }

  // Presentation types
  if (
    mimeType.startsWith('application/vnd.ms-powerpoint') ||
    mimeType.startsWith('application/vnd.openxmlformats-officedocument.presentationml') ||
    mimeType.startsWith('application/vnd.oasis.opendocument.presentation')
  ) {
    return 'presentation';
  }

  return 'other';
}

const SIZE_UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'] as const;

/** A byte count as "1.5 MB", with the locale's decimal separator (the UI's by default). */
export function formatFileSize(bytes: number, locale?: string): string {
  const i = bytes > 0 ? Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), 4) : 0;
  let lang = locale;
  if (!lang) {
    try {
      lang = getLocale();
    } catch {
      // No request locale (e.g. a script); the runtime default will do
    }
  }
  return new Intl.NumberFormat(lang, {
    style: 'unit',
    unit: SIZE_UNITS[i],
    unitDisplay: 'short',
    maximumFractionDigits: i === 0 ? 0 : 1
  }).format(bytes / 1024 ** i);
}

/** An image's pixel size, e.g. `2400 × 3600`; empty when it has none stored. */
export function formatDimensions(file: { width?: number | null; height?: number | null }): string {
  return file.width && file.height ? `${file.width} × ${file.height}` : '';
}

export function validateFile(
  file: File,
  options: { maxSize?: number; accept?: string } = {}
): string | null {
  if (options.maxSize && file.size > options.maxSize) {
    return `File size exceeds maximum allowed size of ${formatFileSize(options.maxSize)}`;
  }

  if (options.accept) {
    const acceptedTypes = options.accept.split(',').map((t) => t.trim());
    const isAccepted = acceptedTypes.some((type) => {
      if (type.startsWith('.')) {
        return file.name.toLowerCase().endsWith(type.toLowerCase());
      }
      return file.type.match(type.replace('*', '.*'));
    });

    if (!isAccepted) {
      return `File type not accepted. Accepted types: ${options.accept}`;
    }
  }

  return null;
}

// CMS-internal function for transforming images by file ID
export function getImage(fileId: string, options: FileTransformOptions = {}): string {
  const {
    width = 512,
    height = 512,
    quality = 70,
    format = 'webp',
    resize = 'cover',
    position,
    crop
  } = options;

  const params = new URLSearchParams();
  params.append('id', fileId);
  params.append('width', width.toString());
  params.append('height', height.toString());
  params.append('quality', quality.toString());
  params.append('format', format);
  params.append('resize', resize);
  if (position) params.append('position', position);
  if (crop) params.append('crop', formatCropParam(crop));
  return `/sailor/api/images/transform?${params.toString()}`;
}
