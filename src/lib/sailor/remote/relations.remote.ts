import { command, query } from '$app/server';
import { can } from 'sailorcms/core/security.server';
import { db } from 'sailorcms/core/db/index.server';
import { liveOnly } from 'sailorcms/core/db/soft-delete';
import {
  canReadContent,
  resolveTarget,
  targetKind,
  type RelationTarget
} from 'sailorcms/core/data/content-target.server';
import { labelsOf } from 'sailorcms/core/content/rows.server';
import { and, asc, count, desc, ne, sql } from 'drizzle-orm';

/**
 * One page of selectable options for a relation field.
 *
 * Search and paging happen in SQL. The pickers used to fetch whole tables and
 * filter in the browser, which is fine for a handful of rows and quietly
 * terrible for a real catalogue.
 */
export const searchRelationOptions = query(
  'unchecked',
  async ({
    target,
    search,
    limit = 50,
    offset = 0,
    excludeId
  }: {
    target: RelationTarget;
    search?: string;
    limit?: number;
    offset?: number;
    /** Usually the item being edited, so it can't relate to itself. */
    excludeId?: string;
  }) => {
    try {
      if (!(await canReadContent())) return { success: false, error: 'Unauthorized' };

      const resolved = resolveTarget(target);
      if (!resolved) return { success: false, error: 'Unknown relation target' };

      const {
        mainTable,
        localesTable,
        usesLocales,
        titleColumn,
        slugColumn,
        sortColumn,
        joinCondition
      } = resolved;

      const conditions: any[] = [liveOnly(mainTable)];
      if (search?.trim()) {
        conditions.push(sql`lower(${titleColumn}) like lower(${`%${search.trim()}%`})`);
      }
      if (excludeId) conditions.push(ne(mainTable.id, excludeId));

      const safeLimit = Math.min(Math.max(limit, 1), 200);

      const rows = usesLocales
        ? await db
            .select({ id: mainTable.id, title: titleColumn, slug: slugColumn ?? mainTable.id })
            .from(mainTable)
            .innerJoin(localesTable, joinCondition)
            .where(and(...conditions))
            .orderBy(asc(sortColumn), desc(mainTable.created_at))
            .limit(safeLimit)
            .offset(offset)
        : await db
            .select({ id: mainTable.id, title: titleColumn, slug: slugColumn ?? mainTable.id })
            .from(mainTable)
            .where(and(...conditions))
            .orderBy(asc(sortColumn), desc(mainTable.created_at))
            .limit(safeLimit)
            .offset(offset);

      const totalRows = usesLocales
        ? await db
            .select({ value: count() })
            .from(mainTable)
            .innerJoin(localesTable, joinCondition)
            .where(and(...conditions))
        : await db
            .select({ value: count() })
            .from(mainTable)
            .where(and(...conditions));

      const total = Number(totalRows[0]?.value ?? 0);
      return {
        success: true,
        items: rows.map((row: any) => ({ id: row.id, title: row.title, slug: row.slug })),
        total,
        hasMore: offset + rows.length < total
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load relation options'
      };
    }
  }
);

/**
 * Titles for a known set of ids.
 *
 * A saved relation value carries bare ids, so a picker needs labels for
 * exactly those — without paging through the whole target table to find them.
 */
export const resolveRelationTitles = query(
  'unchecked',
  async ({ target, ids }: { target: RelationTarget; ids: string[] }) => {
    try {
      if (!Array.isArray(ids) || ids.length === 0) return { success: true as const, items: [] };
      if (!(await canReadContent())) return { success: false as const, error: 'Unauthorized' };

      const named = targetKind(target);
      if (!named) return { success: false as const, error: 'Unknown relation target' };

      // Deleted targets drop out
      const labels = await labelsOf(named.kind, named.slug, ids.slice(0, 500));
      return {
        success: true as const,
        items: [...labels].map(([id, label]) => ({ id, title: label.title ?? '' }))
      };
    } catch (error) {
      return {
        success: false as const,
        error: error instanceof Error ? error.message : 'Failed to resolve relation titles'
      };
    }
  }
);

export const getRelationItem = command(
  'unchecked',
  async ({ scope, slug, id }: { scope: 'global' | 'collection'; slug: string; id: string }) => {
    if (!(await can('read', 'content'))) return { success: false, error: 'Forbidden' };
    try {
      if (!id || !slug || (scope !== 'global' && scope !== 'collection')) {
        return { success: false, error: 'Invalid parameters' };
      }

      const label = (await labelsOf(scope, slug, [id])).get(id);
      return { success: true, item: label ? { id, title: label.title } : null };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to load relation item'
      };
    }
  }
);
