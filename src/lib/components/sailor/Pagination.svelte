<script lang="ts">
  import { goto } from '$app/navigation';
  import { page as pageState } from '$app/state';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { Label } from 'sailorcms/components/ui/label/index.js';
  import * as Select from 'sailorcms/components/ui/select/index.js';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import ChevronsLeft from '@lucide/svelte/icons/chevrons-left';
  import ChevronsRight from '@lucide/svelte/icons/chevrons-right';
  import { m } from '$sailor/i18n';

  const {
    page,
    pageSize,
    totalItems,
    totalPages,
    hasNextPage,
    hasPreviousPage,
    onPageChange,
    onPageSizeChange,
    pageSizeOptions = [20, 50, 100],
    showTotalItems = true,
    showPageSizeSelector = true,
    useUrlNavigation = false,
    class: className = 'py-4'
  }: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
    onPageChange?: (page: number) => Promise<void>;
    onPageSizeChange?: (pageSize: number) => Promise<void>;
    pageSizeOptions?: number[];
    showTotalItems?: boolean;
    showPageSizeSelector?: boolean;
    useUrlNavigation?: boolean;
    class?: string;
  } = $props();

  async function goToPage(newPage: number) {
    if (useUrlNavigation) {
      const url = new URL(pageState.url.href);
      url.searchParams.set('page', newPage.toString());
      await goto(url.pathname + url.search);
    } else if (onPageChange) {
      await onPageChange(newPage);
    }
  }

  async function changePageSize(newPageSize: string) {
    const size = Number(newPageSize);
    if (useUrlNavigation) {
      const url = new URL(pageState.url.href);
      url.searchParams.set('pageSize', newPageSize);
      url.searchParams.set('page', '1'); // Reset to first page
      await goto(url.pathname + url.search);
    } else if (onPageSizeChange) {
      await onPageSizeChange(size);
    }
  }

  async function goToFirstPage() {
    await goToPage(1);
  }

  async function goToLastPage() {
    await goToPage(totalPages);
  }

  async function goToNextPage() {
    if (hasNextPage) {
      await goToPage(page + 1);
    }
  }

  async function goToPreviousPage() {
    if (hasPreviousPage) {
      await goToPage(page - 1);
    }
  }
</script>

<!-- One quiet line: the range shown, rows per page and the page controls -->
<div
  class={['text-muted-foreground text-hint flex flex-wrap items-center gap-x-3 gap-y-2', className]}
>
  {#if showTotalItems}
    <span>
      {m.pagination_showing_results({
        from: Math.min((page - 1) * pageSize + 1, totalItems),
        to: Math.min(page * pageSize, totalItems),
        total: totalItems
      })}
    </span>
  {/if}
  <div class="ml-auto flex items-center gap-2">
    {#if showPageSizeSelector}
      <Label for="rows-per-page" class="text-muted-foreground text-hint font-normal">
        {m.pagination_rows_per_page()}
      </Label>
      <Select.Root
        type="single"
        value={pageSize.toString()}
        onValueChange={(value: string) => changePageSize(value)}
      >
        <Select.Trigger size="sm" class="text-foreground w-18 font-semibold" id="rows-per-page">
          {pageSize}
        </Select.Trigger>
        <Select.Content side="top">
          {#each pageSizeOptions as size (size)}
            <Select.Item value={size.toString()}>{size}</Select.Item>
          {/each}
        </Select.Content>
      </Select.Root>
    {/if}
    {#if totalPages > 1}
      <span class="pl-2 whitespace-nowrap">
        {m.pagination_page_position({ current: page, total: totalPages })}
      </span>
      {#each [{ icon: ChevronsLeft, go: goToFirstPage, off: !hasPreviousPage, label: m.pagination_first() }, { icon: ChevronLeft, go: goToPreviousPage, off: !hasPreviousPage, label: m.pagination_previous() }, { icon: ChevronRight, go: goToNextPage, off: !hasNextPage, label: m.pagination_next() }, { icon: ChevronsRight, go: goToLastPage, off: !hasNextPage, label: m.pagination_last() }] as step (step.label)}
        <Button
          variant="ghost"
          size="icon-sm"
          onclick={step.go}
          disabled={step.off}
          aria-label={step.label}
        >
          <step.icon />
        </Button>
      {/each}
    {/if}
  </div>
</div>
