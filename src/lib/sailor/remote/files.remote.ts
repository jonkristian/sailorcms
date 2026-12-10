// SvelteKit remote functions for file management (cross-cutting)
import { command, query, getRequestEvent } from '$app/server';
import { can } from 'sailorcms/core/security.server';
import { db } from 'sailorcms/core/db/index.server';
import { files as filesTable, users as usersTable } from '$sailor/generated/schema';
import { eq, like, desc, inArray, sql, and, count } from 'drizzle-orm';
import { TagService } from 'sailorcms/core/services/tag.server';
import { liveOnly } from 'sailorcms/core/db/soft-delete';
import { StorageProviderFactory } from 'sailorcms/core/services/storage-provider.server';
import { type FileType } from 'sailorcms/core/files/file.server';
import { repairFileURLs } from 'sailorcms/scripts/repair-file-urls';
import { checkUpload, hashFile, storeUpload } from 'sailorcms/core/files/store.server';
import { ImageEditService } from 'sailorcms/core/services/image-edit.server';
import { parsePreviousCopies } from 'sailorcms/core/files/image-edits';
import { fileUses, usedFileIds } from 'sailorcms/core/files/file-usage.server';

/**
 * Delete files
 */
export const deleteFiles = command('unchecked', async ({ ids }: { ids: string[] }) => {
  const { locals } = getRequestEvent();

  if (!Array.isArray(ids) || ids.length === 0) {
    return { success: false, error: 'File IDs are required' };
  }

  try {
    let successCount = 0;
    let errorCount = 0;
    const errorMessages: string[] = [];

    // Process each file
    for (const fileId of ids) {
      try {
        // Get file details for ACL check using direct DB query
        const fileResults = await db
          .select()
          .from(filesTable)
          .where(eq(filesTable.id, fileId))
          .limit(1);
        if (!fileResults[0]) {
          errorCount++;
          const errorMessage = 'File not found';
          if (!errorMessages.includes(errorMessage)) {
            errorMessages.push(errorMessage);
          }
          continue;
        }

        const file = fileResults[0];

        // Check if user can delete this file
        const canDelete = await locals.security.hasPermission('delete', 'files');

        if (!canDelete) {
          const errorMessage = 'You do not have permission to delete files';
          errorCount++;
          if (!errorMessages.includes(errorMessage)) {
            errorMessages.push(errorMessage);
          }
          continue;
        }

        // Soft-delete: keep the physical file on disk so restore can re-link
        // it without a re-upload. The blob is reaped only on hard-purge.
        await db
          .update(filesTable)
          .set({
            deleted_at: new Date(),
            deleted_by: locals.user?.id ?? null,
            updated_at: new Date()
          })
          .where(eq(filesTable.id, fileId));
        successCount++;
      } catch (err) {
        errorCount++;
        const errorMessage = 'Failed to delete file';
        if (!errorMessages.includes(errorMessage)) {
          errorMessages.push(errorMessage);
        }
      }
    }

    if (errorCount === 0) {
      return { success: true, deletedCount: successCount };
    } else if (successCount > 0) {
      return { success: true, deletedCount: successCount };
    } else {
      return { success: false, error: errorMessages[0] || 'Failed to delete files' };
    }
  } catch (err) {
    return { success: false, error: 'Failed to delete file(s)' };
  }
});

/**
 * Restore a soft-deleted file. The physical blob was preserved on soft-delete,
 * so this just clears the deleted_at flag — no re-upload needed.
 */
export const restoreFile = command('unchecked', async ({ fileId }: { fileId: string }) => {
  const { locals } = getRequestEvent();

  if (!fileId) {
    return { success: false, error: 'File ID is required' };
  }

  const canUpdate = await locals.security.hasPermission('update', 'files');
  if (!canUpdate) {
    return { success: false, error: 'You do not have permission to restore files' };
  }

  try {
    await db
      .update(filesTable)
      .set({ deleted_at: null, deleted_by: null, updated_at: new Date() })
      .where(eq(filesTable.id, fileId));
    return { success: true, message: 'File restored' };
  } catch (err) {
    return { success: false, error: 'Failed to restore file' };
  }
});

/**
 * Reconstruct a File object from serializable format
 */
function reconstructFile(fileData: {
  name: string;
  type: string;
  size: number;
  lastModified: number;
  data: Uint8Array;
}): File {
  const blob = new Blob([new Uint8Array(fileData.data)], { type: fileData.type });
  return new File([blob], fileData.name, {
    type: fileData.type,
    lastModified: fileData.lastModified
  });
}

/**
 * Upload files
 */
export const uploadFiles = command(
  'unchecked',
  async ({
    files,
    options = {}
  }: {
    files: Array<{
      name: string;
      type: string;
      size: number;
      lastModified: number;
      data: Uint8Array;
    }>;
    options?: {
      alt?: string;
      title?: string;
      description?: string;
      maxSize?: number;
      accept?: string;
      created_at?: Date;
    };
  }) => {
    const { locals } = getRequestEvent();

    if (!Array.isArray(files) || files.length === 0) {
      return { success: false, error: 'No files provided' };
    }
    if (!can('create', 'files')) {
      return { success: false, error: 'You do not have permission to create files' };
    }

    try {
      const uploadResults: FileType[] = [];
      const errors: Array<{ filename: string; error: string }> = [];

      for (const fileData of files) {
        try {
          const file = reconstructFile(fileData);
          uploadResults.push(await storeUpload(file, { ...options, author: locals.user?.id }));
        } catch (err) {
          errors.push({
            filename: fileData.name,
            error: err instanceof Error ? err.message : 'Upload failed'
          });
        }
      }

      if (uploadResults.length === 0) {
        const errorMessage = `All file uploads failed: ${errors.map((e) => `${e.filename}: ${e.error}`).join(', ')}`;
        return { success: false, error: errorMessage };
      }

      return {
        success: true,
        message: `${uploadResults.length} file(s) uploaded successfully`,
        files: uploadResults,
        uploadedCount: uploadResults.length,
        ...(errors.length > 0 && { errors })
      };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to upload files'
      };
    }
  }
);

/**
 * Update file metadata
 */
export const updateFile = command(
  'unchecked',
  async ({
    fileId,
    updates,
    tags
  }: {
    fileId: string;
    updates: {
      alt?: string;
      title?: string;
      description?: string;
    };
    tags?: string[];
  }) => {
    const { locals } = getRequestEvent();

    if (!fileId) {
      return { success: false, error: 'File ID is required' };
    }

    try {
      // Get file for permission check using direct DB query
      const fileResults = await db
        .select()
        .from(filesTable)
        .where(eq(filesTable.id, fileId))
        .limit(1);
      if (!fileResults[0]) {
        return { success: false, error: 'File not found' };
      }
      const file = fileResults[0];

      // Check permissions
      const canUpdate = await locals.security.hasPermission('update', 'files');

      if (!canUpdate) {
        return {
          success: false,
          error: 'You do not have permission to update files'
        };
      }

      await db
        .update(filesTable)
        .set({ ...updates, updated_at: new Date() })
        .where(eq(filesTable.id, fileId));

      if (tags && Array.isArray(tags)) {
        await TagService.tagEntity('file', fileId, tags);
      }

      const updatedFileResults = await db
        .select()
        .from(filesTable)
        .where(eq(filesTable.id, fileId))
        .limit(1);
      const updatedFile = updatedFileResults[0];

      if (!updatedFile) {
        return { success: false, error: 'File not found' };
      }

      return {
        success: true,
        message: 'File updated successfully',
        file: updatedFile
      };
    } catch (err) {
      return { success: false, error: 'Failed to update file' };
    }
  }
);

/**
 * Bulk update tags for files
 */
export const updateFilesTags = command(
  'unchecked',
  async ({
    ids,
    tags,
    mode = 'replace'
  }: {
    ids: string[];
    tags: string[];
    mode?: 'replace' | 'add' | 'remove';
  }) => {
    const { locals } = getRequestEvent();

    if (!Array.isArray(ids) || ids.length === 0) {
      return { success: false, error: 'File IDs are required' };
    }

    if (!Array.isArray(tags)) {
      return { success: false, error: 'Tags must be an array' };
    }

    try {
      let successCount = 0;
      let errorCount = 0;
      const errorMessages: string[] = [];

      for (const fileId of ids) {
        try {
          let result;

          // Check permissions first (entity-specific)
          const fileResults = await db
            .select()
            .from(filesTable)
            .where(eq(filesTable.id, fileId))
            .limit(1);
          const file = fileResults[0];
          if (!file) {
            errorCount++;
            errorMessages.push('File not found');
            continue;
          }

          const canUpdate = await locals.security.hasPermission('update', 'files');
          if (!canUpdate) {
            errorCount++;
            errorMessages.push('You do not have permission to update files');
            continue;
          }

          // Use TagService for tag operations
          if (mode === 'add') {
            // Get current tags and add new ones
            const currentTags = await TagService.getTagsForEntity('file', fileId);
            const currentTagNames = currentTags.map((tag) => tag.name);
            const allTagNames = [...new Set([...currentTagNames, ...tags])]; // Deduplicate
            await TagService.tagEntity('file', fileId, allTagNames);
            result = { success: true, message: `${tags.length} tag(s) added successfully` };
          } else if (mode === 'remove') {
            // Get current tags and remove specified ones
            const currentTags = await TagService.getTagsForEntity('file', fileId);
            const currentTagNames = currentTags.map((tag) => tag.name);
            const remainingTagNames = currentTagNames.filter((tagName) => !tags.includes(tagName));
            await TagService.tagEntity('file', fileId, remainingTagNames);
            result = { success: true, message: `${tags.length} tag(s) removed successfully` };
          } else if (mode === 'replace') {
            // Replace all tags
            await TagService.tagEntity('file', fileId, tags);
            result = { success: true, message: 'Tags updated successfully' };
          }

          successCount++;
        } catch (err) {
          errorCount++;
          const errorMessage = 'Failed to update tags';
          if (!errorMessages.includes(errorMessage)) {
            errorMessages.push(errorMessage);
          }
        }
      }

      if (errorCount === 0) {
        const message =
          successCount === 1
            ? 'Tags updated successfully'
            : `Tags updated for ${successCount} files`;
        return { success: true, message, updatedCount: successCount };
      } else if (successCount > 0) {
        const message = `Tags updated for ${successCount} files, ${errorCount} failed: ${errorMessages[0]}`;
        return { success: true, message, updatedCount: successCount };
      } else {
        return { success: false, error: errorMessages[0] || 'Failed to update tags' };
      }
    } catch (err) {
      return { success: false, error: 'Failed to update tags' };
    }
  }
);

/**
 * Get a single file by ID
 */
export const getFile = command('unchecked', async ({ fileId }: { fileId: string }) => {
  if (!(await can('read', 'files'))) return { success: false, error: 'Forbidden' };
  if (!fileId) {
    return { success: false, error: 'File ID is required' };
  }

  try {
    const fileResults = await db
      .select()
      .from(filesTable)
      .where(eq(filesTable.id, fileId))
      .limit(1);
    const file = fileResults[0];
    if (!file) {
      return { success: false, error: 'File not found' };
    }

    // Generate URL if not stored
    if (!file.url || file.url === '') {
      const storageProvider = await StorageProviderFactory.getProvider();
      const url = await storageProvider.getPublicUrl(file.path);
      const fileWithUrl = { ...file, url };
      return { success: true, file: fileWithUrl };
    }

    return { success: true, file };
  } catch (err) {
    return { success: false, error: 'Failed to get file' };
  }
});

/**
 * Get files with pagination and search
 */
export const getFiles = query(
  'unchecked',
  async ({
    limit = 50,
    offset = 0,
    search,
    type = 'all',
    ids
  }: {
    limit?: number;
    offset?: number;
    search?: string;
    type?: 'image' | 'document' | 'all';
    ids?: string[];
  }) => {
    if (!(await can('read', 'files'))) return { success: false, error: 'Forbidden' };
    try {
      // If specific IDs are requested, fetch them directly
      if (ids && ids.length > 0) {
        const filesResult = await db
          .select()
          .from(filesTable)
          .where(inArray(filesTable.id, ids))
          .orderBy(desc(filesTable.created_at));

        // Generate URLs for files that don't have them stored
        const storageProvider = await StorageProviderFactory.getProvider();
        const filesWithUrls = await Promise.all(
          filesResult.map(async (file: FileType) => {
            if (file.url && file.url !== '') {
              return file;
            } else {
              const url = await storageProvider.getPublicUrl(file.path);
              return { ...file, url };
            }
          })
        );

        return {
          success: true,
          files: filesWithUrls,
          total: filesWithUrls.length
        };
      }

      // Regular query with filtering. Picker / browse paths must hide
      // soft-deleted files; the `ids` branch above stays unfiltered so
      // FileField can still resolve referenced-but-deleted files for badging.
      const whereConditions = [liveOnly(filesTable)];

      // Add type filtering
      if (type !== 'all') {
        if (type === 'image') {
          whereConditions.push(like(filesTable.mime_type, 'image/%'));
        } else if (type === 'document') {
          whereConditions.push(
            sql`${filesTable.mime_type} NOT LIKE 'image/%' AND ${filesTable.mime_type} NOT LIKE 'video/%'`
          );
        }
      }

      // Add search filtering
      if (search) {
        whereConditions.push(like(filesTable.name, `%${search}%`));
      }

      // Get total count
      const totalResult = await db
        .select({ count: count() })
        .from(filesTable)
        .where(whereConditions.length > 0 ? and(...whereConditions) : undefined);

      // Get paginated files
      const filesResult = await db
        .select()
        .from(filesTable)
        .where(whereConditions.length > 0 ? and(...whereConditions) : undefined)
        .orderBy(desc(filesTable.created_at))
        .limit(limit)
        .offset(offset);

      // Generate URLs for files that don't have them stored
      const storageProvider = await StorageProviderFactory.getProvider();
      const filesWithUrls = await Promise.all(
        filesResult.map(async (file: FileType) => {
          if (file.url && file.url !== '') {
            return file;
          } else {
            const url = await storageProvider.getPublicUrl(file.path);
            return { ...file, url };
          }
        })
      );

      return {
        success: true,
        files: filesWithUrls,
        total: totalResult[0].count
      };
    } catch (err) {
      return { success: false, error: 'Failed to get files' };
    }
  }
);

/**
 * Get tags for a file
 */
export const getFileTags = command('unchecked', async ({ fileId }: { fileId: string }) => {
  if (!(await can('read', 'files'))) return { success: false, error: 'Forbidden' };
  if (!fileId) {
    return { success: false, error: 'File ID is required' };
  }

  try {
    const tags = await TagService.getTagsForEntity('file', fileId);
    return { success: true, tags };
  } catch (err) {
    return { success: false, error: 'Failed to get file tags' };
  }
});

/**
 * Repair file URLs
 */
export const repairFileUrls = command(
  'unchecked',
  async ({
    dryRun = false,
    provider = 'auto'
  }: {
    dryRun?: boolean;
    provider?: 'local' | 's3' | 'auto';
  }) => {
    if (!(await can('update', 'files'))) return { success: false, error: 'Forbidden' };
    try {
      const stats = await repairFileURLs({
        dryRun,
        provider: provider as 'local' | 's3' | 'auto'
      });

      return {
        success: true,
        ...stats
      };
    } catch (error) {
      console.error('File repair error:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to repair file URLs'
      };
    }
  }
);

/**
 * Check files in storage (dry run)
 */
export const checkFiles = command('unchecked', async () => {
  if (!(await can('read', 'files'))) return { success: false as const, error: 'Forbidden' };
  try {
    const stats = { scanned: 0, imported: 0, errors: 0, skipped: 0 };

    // Get storage provider
    const storageProvider = await StorageProviderFactory.getProvider();

    const isKnown = await knownStoragePaths();

    // Scan storage for files
    const storageFiles = await storageProvider.listFiles();
    stats.scanned = storageFiles.length;

    const filesToImport = storageFiles.filter((file) => {
      const notExists = !isKnown(file.path);

      if (!notExists) {
        stats.skipped++;
        return false;
      }
      return true;
    });

    return {
      success: true as const,
      message: `Found ${filesToImport.length} files to import`,
      stats: { ...stats, imported: filesToImport.length },
      files: filesToImport.slice(0, 10) // Preview first 10
    };
  } catch (error) {
    console.error('Check files failed:', error);
    return {
      success: false as const,
      error: 'Check files failed',
      message: error instanceof Error ? error.message : 'Unknown error'
    };
  }
});

/**
 * Import files from storage
 */
export const importFiles = command(
  'unchecked',
  async ({ dryRun = false }: { dryRun?: boolean }) => {
    const { locals } = getRequestEvent();
    if (!can('create', 'files')) {
      return { success: false, error: 'You do not have permission to import files' };
    }

    try {
      const stats = { scanned: 0, imported: 0, errors: 0, skipped: 0 };

      // Get storage provider
      const storageProvider = await StorageProviderFactory.getProvider();

      const isKnown = await knownStoragePaths();

      // Scan storage for files
      const storageFiles = await storageProvider.listFiles();
      stats.scanned = storageFiles.length;

      const filesToImport = storageFiles.filter((file) => {
        const notExists = !isKnown(file.path);

        if (!notExists) {
          stats.skipped++;
          return false;
        }
        return true;
      });

      if (dryRun) {
        return {
          success: true,
          message: `Found ${filesToImport.length} files to import`,
          stats: { ...stats, imported: filesToImport.length },
          files: filesToImport.slice(0, 10) // Preview first 10
        };
      }

      // Import files
      for (const file of filesToImport) {
        try {
          const filename = file.path.split('/').pop() || file.path;
          const publicUrl = await storageProvider.getPublicUrl(file.path);

          // Get MIME type from filename
          const ext = filename.includes('.') ? '.' + filename.split('.').pop()?.toLowerCase() : '';
          const mimeTypes: Record<string, string> = {
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.png': 'image/png',
            '.gif': 'image/gif',
            '.webp': 'image/webp',
            '.svg': 'image/svg+xml',
            '.pdf': 'application/pdf',
            '.txt': 'text/plain',
            '.doc': 'application/msword',
            '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
          };
          const mimeType = mimeTypes[ext] || 'application/octet-stream';

          await db.insert(filesTable).values({
            name: filename,
            mime_type: mimeType,
            size: file.size || 0,
            path: file.path,
            url: publicUrl,
            author: locals.user?.id || null, // Set current user as author for imported files
            created_at: new Date(),
            updated_at: new Date()
          });

          stats.imported++;
        } catch (error) {
          console.error('Import error for', file.path, error);
          stats.errors++;
        }
      }

      return {
        success: true,
        message: `Imported ${stats.imported} files successfully`,
        stats
      };
    } catch (error) {
      console.error('Import failed:', error);
      return {
        success: false,
        error: 'Import failed',
        message: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }
);

/**
 * Every blob a file row owns: its current path and, for edited images, the
 * upload and earlier rendered copies behind it. Local storage lists bare filenames while uploads store
 * `uploadDir/filename`, so basenames match too (filenames carry a random
 * suffix, so they do not collide across folders).
 */
async function knownStoragePaths(): Promise<(path: string) => boolean> {
  const rows = await db
    .select({
      path: filesTable.path,
      original_path: filesTable.original_path,
      previous_copies: filesTable.previous_copies
    })
    .from(filesTable);
  const known = new Set<string>();
  for (const row of rows) {
    const copies = parsePreviousCopies(row.previous_copies).map((c) => c.path);
    for (const p of [row.path, row.original_path, ...copies]) {
      if (!p) continue;
      known.add(p);
      known.add(p.split('/').pop()!);
    }
  }
  return (path) => known.has(path) || known.has(path.split('/').pop()!);
}

/**
 * Edit an image: crop, rotate, flip and focal point, see `ImageEdits`. The
 * edits replace the file's current ones and are rendered from its original
 * upload; `{}` resets it. With `asCopy`, a new file is created instead and
 * the source file is left alone.
 */
export const editImage = command(
  'unchecked',
  async ({
    fileId,
    edits,
    asCopy = false
  }: {
    fileId: string;
    edits: unknown;
    asCopy?: boolean;
  }) => {
    const { locals } = getRequestEvent();
    if (!fileId) return { success: false, error: 'File ID is required' };

    const permission = asCopy ? 'create' : 'update';
    if (!(await locals.security.hasPermission(permission, 'files'))) {
      return { success: false, error: `You do not have permission to ${permission} files` };
    }

    try {
      const [file] = await db
        .select()
        .from(filesTable)
        .where(and(eq(filesTable.id, fileId), liveOnly(filesTable)))
        .limit(1);
      if (!file) return { success: false, error: 'File not found' };

      const saved = asCopy
        ? await ImageEditService.saveAsCopy(file, edits, locals.user?.id ?? null)
        : await ImageEditService.save(file, edits);
      return { success: true, file: saved };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to edit image'
      };
    }
  }
);

/**
 * Find files by tags
 */
export const findFilesByTags = command(
  'unchecked',
  async ({ tags, matchAll = false }: { tags: string[]; matchAll?: boolean }) => {
    if (!(await can('read', 'files'))) return { success: false, error: 'Forbidden' };
    if (!Array.isArray(tags) || tags.length === 0) {
      return { success: false, error: 'Tags are required' };
    }

    try {
      const fileIds = await TagService.findEntitiesByTags('file', tags, matchAll);
      return { success: true, fileIds };
    } catch (err) {
      return { success: false, error: 'Failed to find files by tags' };
    }
  }
);

/**
 * Get author name by user ID
 */
export const getAuthor = query('unchecked', async ({ userId }: { userId: string }) => {
  if (!(await can('read', 'files'))) return { success: false, error: 'Forbidden' };
  if (!userId) return { success: true, name: null };

  try {
    const user = await db
      .select({ name: usersTable.name })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .limit(1);

    return {
      success: true,
      name: user[0]?.name || null
    };
  } catch (err) {
    return { success: true, name: null };
  }
});

/** The items and globals a file is used in, for the media library's details. */
export const getFileUses = query('unchecked', async ({ fileId }: { fileId: string }) => {
  const { locals } = getRequestEvent();
  if (!fileId || !(await locals.security.hasPermission('read', 'files'))) return [];
  return fileUses(fileId);
});

/** How many files aren't used anywhere, for the media library's filters. */
export const countUnusedFiles = query(async () => {
  const { locals } = getRequestEvent();
  if (!(await locals.security.hasPermission('read', 'files'))) return 0;
  const live = await db.select({ id: filesTable.id }).from(filesTable).where(liveOnly(filesTable));
  const used = await usedFileIds(live.map((row: { id: string }) => row.id));
  return live.length - used.size;
});

/**
 * Swap a file's contents for a new upload, keeping its id, so every place using it shows
 * the new one. The old copy stays stored, so links already copied out keep working.
 */
export const replaceFile = command(
  'unchecked',
  async ({
    fileId,
    file: fileData
  }: {
    fileId: string;
    file: { name: string; type: string; size: number; lastModified: number; data: Uint8Array };
  }) => {
    const { locals } = getRequestEvent();
    if (!(await locals.security.hasPermission('update', 'files'))) {
      return { success: false, error: 'You do not have permission to update files' };
    }
    const [row] = await db.select().from(filesTable).where(eq(filesTable.id, fileId)).limit(1);
    if (!row) return { success: false, error: 'File not found' };

    try {
      const file = reconstructFile(fileData);
      await checkUpload(file);

      const storageProvider = await StorageProviderFactory.getProvider();
      const stored = await storageProvider.uploadFile(file);
      const kept = [
        ...parsePreviousCopies(row.previous_copies),
        { path: row.path, url: row.url },
        ...(row.original_path && row.original_url
          ? [{ path: row.original_path, url: row.original_url }]
          : [])
      ];

      await db
        .update(filesTable)
        .set({
          mime_type: file.type,
          size: file.size,
          path: stored.path,
          url: stored.url,
          hash: await hashFile(file),
          edits: null,
          original_path: null,
          original_url: null,
          previous_copies: JSON.stringify(kept),
          updated_at: new Date()
        })
        .where(eq(filesTable.id, fileId));
      return { success: true };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to replace file'
      };
    }
  }
);
