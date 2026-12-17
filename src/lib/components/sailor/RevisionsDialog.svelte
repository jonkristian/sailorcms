<script lang="ts">
  import WakeLoader from 'sailorcms/components/sailor/harbour/WakeLoader.svelte';
  import './RevisionsDialog.css';
  import * as Dialog from 'sailorcms/components/ui/dialog/index.js';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import History from '@lucide/svelte/icons/history';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import { diffLines } from 'diff';
  import { formatDetailedDate, formatRelativeTime } from 'sailorcms/core/utils/date';
  import {
    revisionChanges,
    type ChangeValue,
    type RevisionChange
  } from 'sailorcms/core/content/revision-changes';
  import { adminFieldLabel } from 'sailorcms/core/ui/field-text';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';
  import { m } from '$sailor/i18n';
  import { highlightJsonSync } from 'sailorcms/core/ui/syntax-highlighting';
  import { toast } from 'sailorcms/core/ui/toast';
  import { getAudienceConfig } from 'sailorcms/core/settings/audiences';

  type Revision = {
    id: string;
    /** Row the snapshot writes back into. For localized collections this is
     *  a `_locales` row id (per-translation history); for non-localized,
     *  the main row id. Used to gate restore — only the currently-active
     *  locale's rows are restorable in one click; siblings show but are
     *  disabled with a hint, because writing a `nb-NO` snapshot into the
     *  active `en` row would clobber the wrong content. */
    entity_id: string;
    /** BCP-47 locale of this revision when the entity is localized; `null`
     *  for non-localized collections. When set, the dialog labels the row
     *  with its locale chip and scopes the diff against the latest
     *  same-locale peer (not the cross-locale latest, which would compare
     *  apples to oranges). */
    locale: string | null;
    created_at: Date | string;
    created_by_id: string | null;
    created_by_name: string | null;
    created_by_email: string | null;
    token_id?: string | null;
    token_name?: string | null;
    data: Record<string, unknown>;
  };

  // Conditionally mounted by the parent ({#if revisionsDialogOpen}) so each
  // open is a fresh component — index resets to "most recent" automatically
  // and there's no $effect / onOpenChange dance. All payloads are preloaded
  // by the parent's server load, so navigation and diff are zero-fetch.
  let {
    revisions,
    activeLocale = null,
    fields = {},
    blocks = {},
    onClose,
    onRestore
  }: {
    revisions: Revision[];
    /** The item's fields, for labels and value shapes in the changes view. */
    fields?: Record<string, any>;
    /** Block definitions by type, for block names and their fields. */
    blocks?: Record<string, { name?: string; fields?: Record<string, any> }>;
    /** BCP-47 locale currently being edited in the parent page. When the
     *  selected revision's `locale` doesn't match, the restore button is
     *  disabled — admins switch translations via the editor's existing
     *  locale switcher to restore a sibling. `null` for non-localized
     *  collections (no gating). */
    activeLocale?: string | null;
    onClose: () => void;
    onRestore: (id: string) => Promise<boolean | void>;
  } = $props();

  let currentIndex = $state(0);
  let restoring = $state(false);
  let showRaw = $state(false);

  const current = $derived<Revision | null>(revisions[currentIndex] ?? null);
  const total = $derived(revisions.length);
  const canGoNewer = $derived(currentIndex > 0);
  const canGoOlder = $derived(currentIndex < total - 1);
  // "Latest" is scoped per-locale on a merged stream so the diff stays
  // meaningful — comparing a `nb-NO` revision to the cross-locale newest
  // would diff a Norwegian payload against an English one. For non-localized
  // (locale === null), behavior is unchanged: peer is revisions[0].
  const latest = $derived<Revision | null>(
    current
      ? current.locale == null
        ? (revisions[0] ?? null)
        : (revisions.find((r) => r.locale === current.locale) ?? null)
      : null
  );
  const isLatest = $derived(!!current && !!latest && current.id === latest.id);
  // Restore writes the snapshot into the currently-active locale's row, so
  // cross-locale restore would clobber the wrong translation. Disable when
  // the selected revision belongs to a different locale; admins switch
  // translations via the editor's locale switcher to restore a sibling.
  const restoreLocaleMismatch = $derived(
    !!current && activeLocale != null && current.locale != null && current.locale !== activeLocale
  );

  // Unified diff lines: when viewing the latest there are no changes so this
  // collapses to a single "unchanged" chunk == plain highlighted source. Any
  // older index produces real add/remove chunks against revisions[0].
  const diffLinesHtml = $derived.by(() => buildDiff(current, latest));

  // Same-locale revision saved just before this one, for what the latest save changed
  const previous = $derived<Revision | null>(
    current
      ? (revisions.slice(currentIndex + 1).find((r) => r.locale === current.locale) ?? null)
      : null
  );
  // An older revision shows what restoring it changes (latest → this version); the
  // latest shows what its own save changed (previous → latest).
  const comparison = $derived.by(() => {
    if (!current || !latest) return null;
    if (!isLatest) {
      return {
        from: latest,
        to: current,
        fromLabel: m.revisions_label_latest(),
        toLabel: m.revisions_label_this()
      };
    }
    if (!previous) return null;
    return {
      from: previous,
      to: current,
      fromLabel: m.revisions_label_before(),
      toLabel: m.revisions_label_after()
    };
  });
  const changes = $derived<RevisionChange[]>(
    comparison
      ? revisionChanges(
          comparison.from.data,
          comparison.to.data,
          fields,
          blocks,
          adminFieldLabel,
          getAudienceConfig()
        )
      : []
  );

  const scopeNote = $derived(
    !isLatest ? m.revisions_changes_vs_latest() : previous ? m.revisions_changed_in_save() : ''
  );

  function valueText(value: ChangeValue): string {
    switch (value.kind) {
      case 'empty':
        return m.revisions_empty_value();
      case 'text':
        return value.text;
      case 'bool':
        return value.value ? m.common_yes() : m.common_no();
      case 'list':
        return value.items.join(', ');
      case 'files':
        return m.revisions_files_count({ count: value.count });
      case 'rows':
        return m.revisions_rows_count({ count: value.count });
    }
  }

  function goNewer() {
    if (canGoNewer) currentIndex -= 1;
  }
  function goOlder() {
    if (canGoOlder) currentIndex += 1;
  }

  async function handleRestore() {
    if (!current || restoring) return;
    restoring = true;
    try {
      const result = await onRestore(current.id);
      if (result !== false) {
        onClose();
      }
    } catch (err) {
      console.error('Restore failed', err);
      toast.error(m.revisions_restore_failed());
    } finally {
      restoring = false;
    }
  }

  function authorLabel(rev: Revision) {
    const who = rev.created_by_name || rev.created_by_email || m.revisions_unknown_author();
    if (!rev.token_id) return who;
    return rev.token_name
      ? m.revisions_via_token({ who, token: rev.token_name })
      : m.revisions_via_revoked_token({ who });
  }

  function fullTimestamp(date: Date | string) {
    return formatDetailedDate(date, getUserLocale());
  }

  // ---------- Diff rendering ----------

  type DiffLine = {
    kind: 'context' | 'added' | 'removed';
    html: string;
  };

  function pretty(value: unknown): string {
    return JSON.stringify(value, null, 2);
  }

  // Highlight the full text once per side, then split on '\n'. JSON
  // pretty-printed by JSON.stringify never produces tokens that span newlines,
  // so the highlighted spans stay self-contained per line — picking out lines
  // by index is safe.
  function buildDiff(viewing: Revision | null, target: Revision | null): DiffLine[] {
    if (!viewing) return [];
    if (!target || viewing.id === target.id) {
      // No comparison — just plain highlighted source as a single context block.
      const html = highlightJsonSync(viewing.data);
      return html.split('\n').map((line) => ({ kind: 'context', html: line }));
    }

    const oldText = pretty(viewing.data);
    const newText = pretty(target.data);
    const oldHtml = highlightJsonSync(oldText).split('\n');
    const newHtml = highlightJsonSync(newText).split('\n');

    const chunks = diffLines(oldText, newText);
    const out: DiffLine[] = [];
    let oldIdx = 0;
    let newIdx = 0;

    for (const chunk of chunks) {
      // diffLines includes trailing '\n' inside chunk.value — drop the empty
      // tail it produces after splitting so we don't render phantom lines.
      const lines = chunk.value.split('\n');
      if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
      const n = lines.length;

      if (chunk.added) {
        for (let i = 0; i < n; i++) out.push({ kind: 'added', html: newHtml[newIdx + i] ?? '' });
        newIdx += n;
      } else if (chunk.removed) {
        for (let i = 0; i < n; i++) out.push({ kind: 'removed', html: oldHtml[oldIdx + i] ?? '' });
        oldIdx += n;
      } else {
        // Unchanged chunks consume the same lines from both sides.
        for (let i = 0; i < n; i++) out.push({ kind: 'context', html: newHtml[newIdx + i] ?? '' });
        oldIdx += n;
        newIdx += n;
      }
    }

    return out;
  }
</script>

<Dialog.Root open={true} onOpenChange={(next) => !next && onClose()}>
  <Dialog.Content class="flex flex-col sm:max-w-3xl">
    <Dialog.Header>
      <div class="flex items-center gap-3">
        <div class="bg-muted flex h-10 w-10 items-center justify-center rounded-full">
          <History class="h-5 w-5" />
        </div>
        <div class="min-w-0 flex-1">
          <Dialog.Title class="text-left">{m.revisions_history_title()}</Dialog.Title>
          <Dialog.Description class="text-left">
            {#if total === 0}
              {m.revisions_empty()}
            {:else if current}
              {#if current.locale}
                <span
                  class="bg-muted mr-1 inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold uppercase"
                  data-locale={current.locale}
                  aria-label={m.revisions_locale_label({ locale: current.locale })}
                >
                  {current.locale}
                </span>
              {/if}
              {fullTimestamp(current.created_at)} · {formatRelativeTime(
                current.created_at,
                getUserLocale()
              )} · {m.revisions_by({ who: authorLabel(current) })}{scopeNote
                ? ` · ${scopeNote}`
                : ''}
            {/if}
          </Dialog.Description>
        </div>
      </div>
    </Dialog.Header>

    {#if total > 0 && current}
      <div class="flex items-center justify-between gap-2 border-b pb-2">
        <Button
          variant="ghost"
          size="sm"
          disabled={!canGoOlder || restoring}
          onclick={goOlder}
          aria-label={m.revisions_aria_older()}
        >
          <ChevronLeft />
          {m.revisions_older()}
        </Button>
        <span class="text-muted-foreground text-hint">
          {m.revisions_position({ current: currentIndex + 1, total })}
          {currentIndex === 0 ? m.revisions_latest_marker() : ''}
        </span>
        <Button
          variant="ghost"
          size="sm"
          disabled={!canGoNewer || restoring}
          onclick={goNewer}
          aria-label={m.revisions_aria_newer()}
        >
          {m.revisions_newer()}
          <ChevronRight />
        </Button>
      </div>

      {#if showRaw}
        <div class="diff-source bg-muted/40 h-[55vh] shrink-0 overflow-auto rounded-md border">
          <div class="hljs language-json m-0 p-3 font-mono text-xs leading-snug whitespace-pre">
            {#each diffLinesHtml as line, i (i)}<span
                class="diff-line"
                class:added={line.kind === 'added'}
                class:removed={line.kind === 'removed'}
              >
                {@html line.html}{'\n'}
              </span>{/each}
          </div>
        </div>
      {:else}
        <div class="h-[55vh] shrink-0 overflow-auto">
          {#if !comparison}
            <p class="text-muted-foreground text-hint py-8 text-center">
              {m.revisions_first_version()}
            </p>
          {:else if changes.length === 0}
            <p class="text-muted-foreground text-hint py-8 text-center">
              {m.revisions_no_changes()}
            </p>
          {:else}
            <ul class="divide-border flex flex-col divide-y rounded-md border">
              {#each changes as change, i (i)}
                <li class="flex flex-col gap-2 p-4">
                  {#if change.type === 'field'}
                    <p class="text-sm font-semibold">
                      {#if change.block}<span class="text-muted-foreground font-normal">
                          {change.block} ›
                        </span>{/if}{change.label}
                    </p>
                    <dl class="revision-values grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-sm">
                      <dt class="text-muted-foreground">{comparison.fromLabel}</dt>
                      <dd class="revision-from">{valueText(change.from)}</dd>
                      <dt class="text-muted-foreground">{comparison.toLabel}</dt>
                      <dd class="revision-to">{valueText(change.to)}</dd>
                    </dl>
                  {:else if change.type === 'blocks-reordered'}
                    <p class="text-sm font-semibold">{m.revisions_blocks_reordered()}</p>
                  {:else}
                    <p class="text-sm font-semibold">
                      {change.type === 'block-added'
                        ? m.revisions_block_added({ block: change.block })
                        : m.revisions_block_removed({ block: change.block })}{#if change.title}<span
                          class="text-muted-foreground font-normal"
                        >
                          : {change.title}
                        </span>{/if}
                    </p>
                  {/if}
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      {/if}
    {:else}
      <div class="text-muted-foreground text-hint py-8 text-center">
        {m.revisions_empty_save_first()}
      </div>
    {/if}

    <Dialog.Footer>
      {#if total > 0 && current}
        <Button variant="ghost" class="sm:mr-auto" onclick={() => (showRaw = !showRaw)}>
          {showRaw ? m.revisions_show_changes() : m.revisions_show_raw()}
        </Button>
      {/if}
      <Button variant="outline" onclick={onClose} disabled={restoring}>{m.common_close()}</Button>
      {#if total > 0 && current && !isLatest}
        {#if restoreLocaleMismatch}
          <span class="text-muted-foreground text-hint self-center">
            {m.revisions_restore_switch_locale({ locale: current.locale ?? '' })}
          </span>
        {/if}
        <Button onclick={handleRestore} disabled={restoring || restoreLocaleMismatch}>
          {#if restoring}
            <WakeLoader label={m.revisions_restore_button()} />
          {:else}
            <RotateCcw />
          {/if}
          {m.revisions_restore_button()}
        </Button>
      {/if}
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
