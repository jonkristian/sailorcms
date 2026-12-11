import { error } from '@sveltejs/kit';
import { can } from 'sailorcms/core/security.server';
import {
  STATUS_CODES,
  countOpenBrokenLinks,
  listBrokenLinks,
  listRedirects,
  type SuggestionFilter
} from 'sailorcms/core/redirects/manage.server';
import type { Pagination } from 'sailorcms/core/types';
import type { PageServerLoad } from './$types';

const SUGGESTION_FILTERS: SuggestionFilter[] = ['exact', 'strong', 'fuzzy', 'none'];

function paging(total: number, page: number, pageSize: number): Pagination {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  return {
    page,
    pageSize,
    totalItems: total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1
  } as Pagination;
}

export const load: PageServerLoad = async ({ url }) => {
  if (!can('read', 'content')) error(403, 'Access denied');

  const params = url.searchParams;
  const tab = params.get('tab') === 'broken' ? 'broken' : 'redirects';
  const page = Math.max(1, parseInt(params.get('page') || '1'));
  const pageSize = Math.max(1, Math.min(100, parseInt(params.get('pageSize') || '20')));
  const offset = (page - 1) * pageSize;
  const search = params.get('search')?.trim() || '';
  const ignored = params.get('show') === 'ignored';
  const suggestionParam = params.get('suggestion') as SuggestionFilter | null;
  const suggestion =
    suggestionParam && SUGGESTION_FILTERS.includes(suggestionParam) ? suggestionParam : undefined;

  const [openCount, list] = await Promise.all([
    countOpenBrokenLinks(),
    tab === 'broken'
      ? listBrokenLinks({ limit: pageSize, offset, search, ignored, suggestion })
      : listRedirects({ limit: pageSize, offset, search })
  ]);

  return {
    tab,
    search,
    ignored,
    suggestion: suggestion ?? null,
    openCount,
    redirects:
      tab === 'redirects' ? (list.items as Awaited<ReturnType<typeof listRedirects>>['items']) : [],
    brokenLinks:
      tab === 'broken' ? (list.items as Awaited<ReturnType<typeof listBrokenLinks>>['items']) : [],
    pagination: paging(list.total, page, pageSize),
    statusCodes: [...STATUS_CODES],
    canEdit: can('update', 'content')
  };
};
