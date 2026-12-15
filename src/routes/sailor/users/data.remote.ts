// SvelteKit remote functions for user management
import { command, getRequestEvent } from '$app/server';
import { db } from 'sailorcms/core/db/index.server';
import { eq, inArray } from 'drizzle-orm';
import { accounts, sessions, users } from '$sailor/generated/schema';
import {
  adoptOrphanedContent,
  handOverContent,
  trashUserContent
} from 'sailorcms/core/services/user-content.server';
import { log } from 'sailorcms/core/utils/logger';

/**
 * Bulk delete users with optional content adoption
 */
export const bulkDeleteUsers = command(
  'unchecked',
  async ({
    ids,
    adoptingUserId,
    trashContent = false
  }: {
    ids: string[];
    adoptingUserId?: string;
    trashContent?: boolean;
  }) => {
    const { locals } = getRequestEvent();

    // Authentication and route-level ACL handled by hooks
    // Additional admin check for user deletion
    if (locals.user!.role !== 'admin') {
      return { success: false, error: 'Admin access required' };
    }

    if (!ids || ids.length === 0) {
      return { success: false, error: 'No user IDs provided' };
    }

    // Prevent admin from deleting themselves
    if (ids.includes(locals.user!.id)) {
      return { success: false, error: 'Cannot delete your own account' };
    }

    // Their content goes to someone (the admin deleting, by default), or to the trash
    const toId = adoptingUserId || locals.user!.id;
    if (!trashContent) {
      if (ids.includes(toId)) {
        return { success: false, error: 'Cannot adopt content to a user being deleted' };
      }
      const [found] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, toId))
        .limit(1);
      if (!found) return { success: false, error: 'Selected user to adopt content does not exist' };
    }

    try {
      if (trashContent) await trashUserContent(ids, locals.user!.id);
      else await handOverContent(ids, toId);

      await db.transaction(async (tx: any) => {
        await tx.delete(sessions).where(inArray(sessions.user_id, ids));
        await tx.delete(accounts).where(inArray(accounts.user_id, ids));
        await tx.delete(users).where(inArray(users.id, ids));
      });

      return { success: true, deletedCount: ids.length };
    } catch (error) {
      log.error('Failed to delete users', { error });
      return { success: false, error: 'Failed to delete users' };
    }
  }
);

/** Make an admin the author of every item and file whose author is gone. */
export const adoptOrphans = command('unchecked', async ({ userId }: { userId: string }) => {
  const { locals } = getRequestEvent();
  if (locals.user?.role !== 'admin') return { success: false, error: 'Admin access required' };
  const [found] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, String(userId)))
    .limit(1);
  if (!found) return { success: false, error: 'User not found' };
  return { success: true, adopted: await adoptOrphanedContent(found.id) };
});
