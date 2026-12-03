import { m } from '$sailor/i18n';

/** A file's kind, translated, from the top-level part of its mime type. */
export function getFileTypeLabel(mimeType: string | undefined | null): string {
  switch ((mimeType?.split('/')[0] || 'other').toLowerCase()) {
    case 'image':
      return m.file_type_image();
    case 'video':
      return m.file_type_video();
    case 'audio':
      return m.file_type_audio();
    case 'application':
    case 'text':
      return m.file_type_document();
    default:
      return m.file_type_other();
  }
}
