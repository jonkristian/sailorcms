// Picking files from the media library, without the look: search and paging of
// the library, what is picked and in which order, and how an upload joins the
// pick. The admin's file picker and the one on the site's pages both draw on
// this, so they behave the same.
//
// The pickers fetch with `getFiles` themselves, from `listArgs` and `selected`:
// a remote query belongs to the component that reads it.

import { debounce } from 'sailorcms/core/utils/debounce';
import type { FileType } from './file';

export type FileKind = 'image' | 'document' | 'all';
export type PickValue = string | string[];

export interface FilePickingProps {
  fileType: FileKind;
  multiple: boolean;
  value: PickValue;
}

type FilesResult = { success: boolean; files?: unknown[]; total?: number } | undefined;

/** A pick as ids, whether it holds one file or several. */
export function pickedIds(value: PickValue | null | undefined): string[] {
  return Array.isArray(value) ? value : value ? [value] : [];
}

/** A library page's files and how many pages there are, from a `getFiles` result. */
export function libraryPage(result: FilesResult, pageSize: number) {
  const files = (result?.success ? (result.files ?? []) : []) as FileType[];
  const total = result?.success ? (result.total ?? 0) : 0;
  return { files, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

/** The picked files in pick order, from a `getFiles({ ids })` result. */
export function pickedFiles(result: FilesResult, ids: string[]): FileType[] {
  if (!result?.success || !result.files) return [];
  const files = result.files as FileType[];
  return ids
    .map((id) => files.find((file) => file.id === id))
    .filter((file): file is FileType => !!file);
}

export class FilePicking {
  #props: () => FilePickingProps;

  /** What the search box holds; the library follows it after a pause. */
  search = $state('');
  #query = $state('');
  page = $state(1);
  pageSize = $state(20);

  constructor(props: () => FilePickingProps) {
    this.#props = props;
  }

  /** What to fetch for the library page on show. */
  get listArgs() {
    return {
      limit: this.pageSize,
      offset: (this.page - 1) * this.pageSize,
      type: this.#props().fileType,
      search: this.#query || undefined
    };
  }

  get selected(): string[] {
    return pickedIds(this.#props().value);
  }

  isSelected = (id: string) => this.selected.includes(id);

  /** The pick after clicking `id`: added or taken out, or the one file when only one can be. */
  toggle(id: string): PickValue {
    const { multiple, value } = this.#props();
    const selected = pickedIds(value);
    if (multiple) {
      return selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
    }
    return id === value ? '' : id;
  }

  /** The pick after an upload: one uploaded file is picked when only one can be. */
  afterUpload(uploaded: FileType[]): PickValue | null {
    return !this.#props().multiple && uploaded.length === 1 ? uploaded[0].id : null;
  }

  goTo(page: number) {
    this.page = Math.max(1, page);
  }

  setPageSize(size: number) {
    this.pageSize = size;
    this.page = 1;
  }

  runSearch = debounce((term: string) => {
    this.#query = term.trim();
    this.page = 1;
  }, 400);
}
