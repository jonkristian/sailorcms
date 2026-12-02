import type { FileType } from 'sailorcms/core/files/file';
import type { Tag } from 'sailorcms/core/types/tag';

/** A file as the media library lists it: with its tags and who uploaded it. */
export type MediaFile = FileType & { tags?: Tag[]; authorName?: string | null };
