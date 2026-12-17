// The file tools: find files to place in content, upload new ones, and
// describe them. Uploads go through `storeUpload`, like the admin's.

import type { File as FileType } from '$sailor/generated/types';
import {
  listFiles,
  restoreFiles,
  trashFile,
  updateFileDetails,
  type FileKind
} from '../files/library.server';
import { fileUses, usedFileIds } from '../files/file-usage.server';
import { maxUploadBytes, storeUpload } from '../files/store.server';
import { downloadFile } from '../files/download.server';
import { ImageProcessor } from '../services/image.server';
import { ToolError, ToolResult, type McpTool } from './protocol';
import {
  IDS_PROPERTY,
  currentUser,
  idsArg,
  intArg,
  requiredString,
  stringArg
} from './tool-kit.server';

function summary(file: FileType) {
  return {
    id: file.id,
    name: file.name,
    mimeType: file.mime_type,
    size: file.size,
    width: file.width ?? null,
    height: file.height ?? null,
    url: file.url,
    alt: file.alt,
    title: file.title,
    description: file.description
  };
}

const DETAILS = {
  alt: { type: 'string', description: 'Alt text: what the image shows, for screen readers' },
  title: { type: 'string' },
  description: { type: 'string' }
};

function details(args: Record<string, unknown>) {
  return {
    alt: stringArg(args, 'alt'),
    title: stringArg(args, 'title'),
    description: stringArg(args, 'description')
  };
}

const listFilesTool: McpTool = {
  name: 'list_files',
  title: 'List files',
  description:
    'Files in the media library, newest first, with the id to put in a file field, the URL to see them at, and whether any content uses them.',
  inputSchema: {
    type: 'object',
    properties: {
      search: { type: 'string', description: 'Matches the name, title or alt text' },
      type: { type: 'string', enum: ['image', 'document', 'all'], default: 'all' },
      unused: { type: 'boolean', description: 'Only files no content uses' },
      deleted: {
        type: 'boolean',
        description: 'Files in the trash instead, most recently deleted first'
      },
      limit: { type: 'integer', minimum: 1, maximum: 100, default: 30 },
      offset: { type: 'integer', minimum: 0, default: 0 }
    },
    additionalProperties: false
  },
  annotations: { readOnlyHint: true },
  access: ['read', 'files'],
  async run(args) {
    const type = stringArg(args, 'type') ?? 'all';
    if (!['image', 'document', 'all'].includes(type)) {
      throw new ToolError('type must be "image", "document" or "all".');
    }
    const { files, total } = await listFiles({
      search: stringArg(args, 'search'),
      inText: true,
      type: type as FileKind,
      unused: args.unused === true,
      deleted: args.deleted === true,
      limit: Math.max(1, intArg(args, 'limit', 30, 100)),
      offset: intArg(args, 'offset', 0, Number.MAX_SAFE_INTEGER)
    });
    const used = await usedFileIds(files.map((file) => file.id));
    return {
      total,
      files: files.map((file) => ({
        ...summary(file),
        inUse: used.has(file.id),
        ...(file.deleted_at ? { deletedAt: file.deleted_at } : {})
      }))
    };
  }
};

const uploadFile: McpTool = {
  name: 'upload_file',
  title: 'Upload a file',
  description:
    'Add a file to the media library from a public URL, or from base64 data for small files. A file already in the library (same bytes) is reused. Returns its id, to put in a file field, and its URL.',
  inputSchema: {
    type: 'object',
    properties: {
      url: { type: 'string', description: 'A public http(s) URL to download' },
      data: { type: 'string', description: 'The file as base64, instead of url' },
      filename: { type: 'string', description: 'Required with data, e.g. harbour.jpg' },
      mimeType: { type: 'string', description: 'Required with data, e.g. image/jpeg' },
      ...DETAILS
    },
    additionalProperties: false
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
  access: ['create', 'files'],
  async run(args) {
    const url = stringArg(args, 'url');
    const data = stringArg(args, 'data');
    if (!url === !data) throw new ToolError('Give either url or data.');
    const maxBytes = await maxUploadBytes();

    let file: File;
    if (url) {
      try {
        file = await downloadFile(url, { maxBytes, publicOnly: true });
      } catch (error) {
        throw new ToolError(`Couldn't download ${url}: ${(error as Error).message}`);
      }
    } else {
      if (data!.length * 0.75 > maxBytes) {
        throw new ToolError(`The file is larger than the ${maxBytes} byte upload limit.`);
      }
      file = new File([Buffer.from(data!, 'base64')], requiredString(args, 'filename'), {
        type: requiredString(args, 'mimeType')
      });
    }

    try {
      const stored = await storeUpload(file, { ...details(args), author: currentUser()?.id });
      return summary(stored);
    } catch (error) {
      throw new ToolError((error as Error).message);
    }
  }
};

const updateFile: McpTool = {
  name: 'update_file',
  title: 'Describe a file',
  description: "Set a file's alt text, title or description. Fields left out are not changed.",
  inputSchema: {
    type: 'object',
    properties: { id: { type: 'string' }, ...DETAILS },
    required: ['id'],
    additionalProperties: false
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
  access: ['update', 'files'],
  async run(args) {
    const file = await updateFileDetails(requiredString(args, 'id'), details(args));
    if (!file) throw new ToolError('There is no such file.');
    return summary(file);
  }
};

const getFile: McpTool = {
  name: 'get_file',
  title: 'Get a file',
  description: "A file's details and the items and globals that use it.",
  inputSchema: {
    type: 'object',
    properties: { id: { type: 'string' } },
    required: ['id'],
    additionalProperties: false
  },
  annotations: { readOnlyHint: true },
  access: ['read', 'files'],
  async run(args) {
    const id = requiredString(args, 'id');
    const [file] = (await listFiles({ ids: [id] })).files;
    if (!file || file.deleted_at) throw new ToolError('There is no such file.');
    return { ...summary(file), usedIn: await fileUses(id) };
  }
};

const deleteFiles: McpTool = {
  name: 'delete_files',
  title: 'Delete files',
  description:
    'Move files that nothing uses to the trash. They can be restored with restore_files until the trash is emptied. Files still used by content are skipped and reported with where they are used.',
  inputSchema: {
    type: 'object',
    properties: { ids: IDS_PROPERTY },
    required: ['ids'],
    additionalProperties: false
  },
  annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
  access: ['delete', 'files'],
  async run(args) {
    const ids = idsArg(args);
    const used = await usedFileIds(ids);
    const userId = currentUser()?.id ?? null;
    const trashed: string[] = [];
    const missing: string[] = [];
    for (const id of ids.filter((id) => !used.has(id))) {
      ((await trashFile(id, userId)) ? trashed : missing).push(id);
    }
    const inUse = await Promise.all(
      [...used].map(async (id) => ({ id, usedIn: (await fileUses(id)).map((use) => use.title) }))
    );
    return { trashed, inUse, notFound: missing };
  }
};

const restoreFilesTool: McpTool = {
  name: 'restore_files',
  title: 'Restore files',
  description:
    'Take files out of the trash, back into the media library. list_files with deleted: true shows what is in the trash.',
  inputSchema: {
    type: 'object',
    properties: { ids: IDS_PROPERTY },
    required: ['ids'],
    additionalProperties: false
  },
  annotations: { readOnlyHint: false, idempotentHint: true },
  access: ['update', 'files'],
  async run(args) {
    const ids = idsArg(args);
    const restored = await restoreFiles(ids);
    return { restored, notInTrash: ids.filter((id) => !restored.includes(id)) };
  }
};

/** Long edge of the copy view_file sends: enough to judge an image, small enough to keep tokens down. */
const VIEW_SIZE = 1024;

const viewFile: McpTool = {
  name: 'view_file',
  title: 'Look at an image',
  description: `See an image from the media library, scaled to fit ${VIEW_SIZE}px: to write alt text, pick a featured image, or check what a file shows.`,
  inputSchema: {
    type: 'object',
    properties: { id: { type: 'string' } },
    required: ['id'],
    additionalProperties: false
  },
  annotations: { readOnlyHint: true },
  access: ['read', 'files'],
  async run(args) {
    const [file] = (await listFiles({ ids: [requiredString(args, 'id')] })).files;
    if (!file || file.deleted_at) throw new ToolError('There is no such file.');
    if (!file.mime_type.startsWith('image/')) {
      throw new ToolError(`${file.name} is not an image (${file.mime_type}).`);
    }
    const image = await ImageProcessor.getProcessedImage(file, {
      width: VIEW_SIZE,
      height: VIEW_SIZE,
      resize: 'inside',
      format: 'jpg',
      quality: 80
    });
    return new ToolResult(summary(file), [
      { data: image.buffer.toString('base64'), mimeType: image.mimeType.replace('jpg', 'jpeg') }
    ]);
  }
};

export const fileTools: McpTool[] = [
  listFilesTool,
  getFile,
  viewFile,
  uploadFile,
  updateFile,
  deleteFiles,
  restoreFilesTool
];
