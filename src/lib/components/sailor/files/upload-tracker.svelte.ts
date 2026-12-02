import { uploadFiles } from 'sailorcms/core/files/upload';
import type { FileType } from 'sailorcms/core/files/file';

export type UploadEntry = {
  name: string;
  image: boolean;
  status: 'waiting' | 'uploading' | 'done' | 'error';
  error?: string;
};

/**
 * Uploads files and keeps track of each, for `FileUploadProgress` to show. The card hides
 * itself a moment after everything went through; with errors it stays until closed.
 */
export class UploadTracker {
  entries = $state<UploadEntry[]>([]);
  open = $state(false);
  busy = $state(false);
  #timer: ReturnType<typeof setTimeout> | undefined;

  #set(name: string, patch: Partial<UploadEntry>) {
    this.entries = this.entries.map((entry) =>
      entry.name === name ? { ...entry, ...patch } : entry
    );
  }

  /** Upload `list`, returning the stored files. */
  async upload(list: FileList | File[]): Promise<FileType[]> {
    const files = Array.from(list);
    if (this.busy || !files.length) return [];
    clearTimeout(this.#timer);
    this.busy = true;
    this.open = true;
    this.entries = files.map((file) => ({
      name: file.name,
      image: file.type.startsWith('image/'),
      status: 'waiting'
    }));
    try {
      const results = await uploadFiles(files, {
        onFileProgress: (name) => this.#set(name, { status: 'uploading' }),
        onFileComplete: (name) => this.#set(name, { status: 'done' }),
        onFileError: (name, error) => this.#set(name, { status: 'error', error })
      });
      if (results.every((r) => r.result?.success)) {
        this.#timer = setTimeout(() => (this.open = false), 4000);
      }
      return results.flatMap((r) => r.result?.files ?? []).filter((f: any) => f?.id);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.entries = this.entries.map((entry) =>
        entry.status === 'done' ? entry : { ...entry, status: 'error', error: message }
      );
      return [];
    } finally {
      this.busy = false;
    }
  }

  close() {
    clearTimeout(this.#timer);
    this.open = false;
  }
}
