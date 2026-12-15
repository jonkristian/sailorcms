import { error } from '@sveltejs/kit';
import { db } from 'sailorcms/core/db/index.server';
import { log } from 'sailorcms/core/utils/logger';
import { users } from '$sailor/generated/schema';
import { or, like, desc, count } from 'drizzle-orm';
import type { PageServerLoad } from './$types';
import type { User } from '$sailor/generated/types';
import type { Pagination } from 'sailorcms/core/types';
import { countOrphanedContent } from 'sailorcms/core/services/user-content.server';

type TransferCandidate = Pick<User, 'id' | 'name' | 'email'>;

export const load: PageServerLoad = async ({ locals, url }) => {
  // Check permission to view users
  if (!(await locals.security.hasPermission('read', 'users'))) {
    throw error(403, 'Access denied: You do not have permission to view users');
  }

  const searchQuery = url.searchParams.get('search') || '';
  const page = Math.max(1, parseInt(url.searchParams.get('page') || '1'));
  const pageSize = Math.max(1, Math.min(100, parseInt(url.searchParams.get('pageSize') || '20')));

  try {
    const where = searchQuery
      ? or(like(users.name, `%${searchQuery}%`), like(users.email, `%${searchQuery}%`))
      : undefined;

    // Everyone, not just this page: deleting users hands their content to one of them
    const [countResult, userResults, transferCandidates] = await Promise.all([
      db.select({ total: count() }).from(users).where(where),
      db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          image: users.image,
          role: users.role,
          created_at: users.created_at,
          updated_at: users.updated_at
        })
        .from(users)
        .where(where)
        .orderBy(desc(users.created_at))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      db.select({ id: users.id, name: users.name, email: users.email }).from(users)
    ]);
    // Items and files whose author is gone, for admins to reassign
    const orphanedCount = locals.user?.role === 'admin' ? await countOrphanedContent() : 0;

    const totalItems = Number(countResult[0]?.total || 0);
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const validPage = totalPages > 0 ? Math.min(page, totalPages) : 1;

    return {
      users: userResults as User[],
      transferCandidates: transferCandidates as TransferCandidate[],
      orphanedCount,
      searchQuery,
      pagination: {
        page: validPage,
        pageSize,
        totalItems,
        totalPages,
        hasNextPage: validPage < totalPages,
        hasPreviousPage: validPage > 1
      } as Pagination
    };
  } catch (error) {
    log.error('Failed to load users', {}, error as Error);
    return {
      users: [] as User[],
      transferCandidates: [] as TransferCandidate[],
      orphanedCount: 0,
      searchQuery,
      pagination: null as Pagination | null
    };
  }
};
