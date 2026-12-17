<script lang="ts">
  import AddTile from 'sailorcms/components/sailor/AddTile.svelte';
  import Callout from 'sailorcms/components/sailor/Callout.svelte';
  import Card from 'sailorcms/components/sailor/Card.svelte';
  import EditorLayout from 'sailorcms/components/sailor/editor/EditorLayout.svelte';
  import EmptyState from 'sailorcms/components/sailor/EmptyState.svelte';
  import PrefillNotice from 'sailorcms/components/sailor/PrefillNotice.svelte';
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import SaveActions from 'sailorcms/components/sailor/SaveActions.svelte';
  import EditorEyebrow from 'sailorcms/components/sailor/editor/EditorEyebrow.svelte';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import Plus from '@lucide/svelte/icons/plus';
  import Puzzle from '@lucide/svelte/icons/puzzle';
  import ChevronsDownUp from '@lucide/svelte/icons/chevrons-down-up';
  import ChevronsUpDown from '@lucide/svelte/icons/chevrons-up-down';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { toast, toastResult } from 'sailorcms/core/ui/toast';
  import { m } from '$sailor/i18n';
  import { Separator } from 'sailorcms/components/ui/separator/index.js';
  import FieldRenderer from 'sailorcms/components/sailor/fields/FieldRenderer.svelte';
  import { updateBlockContent } from 'sailorcms/core/content/blocks';
  import BlockCard from 'sailorcms/components/sailor/editor/BlockCard.svelte';
  import DeleteDialog from 'sailorcms/components/sailor/dialogs/DeleteDialog.svelte';
  import IconAction from 'sailorcms/components/sailor/editor/IconAction.svelte';
  import BlockPicker from 'sailorcms/components/sailor/editor/BlockPicker.svelte';
  import * as Select from 'sailorcms/components/ui/select/index.js';
  import SettingsPopover from 'sailorcms/components/sailor/editor/SettingsPopover.svelte';
  import AnchorField from 'sailorcms/components/sailor/editor/AnchorField.svelte';
  import AudiencesField from 'sailorcms/components/sailor/editor/AudiencesField.svelte';
  import { audienceLabels, getAudienceConfig } from 'sailorcms/core/settings/audiences';
  import { shownTo } from 'sailorcms/core/content/audiences';
  import PageRoute from 'sailorcms/components/sailor/editor/PageRoute.svelte';
  import { BlockFocus } from 'sailorcms/components/sailor/editor/block-focus.svelte';
  import {
    DETAILS_ID,
    copyBlockContent,
    blockIcon,
    blocksToClipboard,
    blocksFromClipboard,
    rememberBlock,
    type BlockOption,
    type ClipboardBlock,
    type RouteStop
  } from 'sailorcms/components/sailor/editor/blocks';
  import { palette, type PaletteCommand } from 'sailorcms/core/ui/palette.svelte';
  import Save from '@lucide/svelte/icons/save';
  import Upload from '@lucide/svelte/icons/upload';
  import EyeOff from '@lucide/svelte/icons/eye-off';
  import Eye from '@lucide/svelte/icons/eye';
  import ClipboardPaste from '@lucide/svelte/icons/clipboard-paste';
  import Globe from '@lucide/svelte/icons/globe';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import Copy from '@lucide/svelte/icons/copy';
  import CopyPlus from '@lucide/svelte/icons/copy-plus';
  import Group from '@lucide/svelte/icons/group';
  import FileText from '@lucide/svelte/icons/file-text';
  import { generateUUID } from 'sailorcms/core/utils/common';
  import {
    toDndItems,
    fromDndItems,
    buildGroupsFromPage,
    makeGroup,
    groupsWithBlocks,
    type EditorGroup
  } from 'sailorcms/core/content/block-groups';
  import {
    buildBlocksFromPage,
    buildFormData,
    collectionPayload
  } from 'sailorcms/core/content/editor-snapshot';
  import { blockGroupsEnabled } from '$sailor/generated/block-groups';
  import NestedList from 'sailorcms/components/sailor/dnd/NestedList.svelte';
  import { withoutTouch } from 'sailorcms/components/sailor/dnd/touch-drag';
  import BlockGroupContainer from 'sailorcms/components/sailor/BlockGroupContainer.svelte';
  import SEOFields, { refreshSeoFromContent } from 'sailorcms/components/sailor/SEOFields.svelte';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import RevisionsDialog from 'sailorcms/components/sailor/RevisionsDialog.svelte';
  import SaveConflictDialog from 'sailorcms/components/sailor/dialogs/SaveConflictDialog.svelte';
  import type { SaveConflict } from 'sailorcms/core/content/save';
  import OverlayLoader from 'sailorcms/components/sailor/OverlayLoader.svelte';
  import { headerRevisions } from 'sailorcms/core/ui/header-revisions.svelte';
  import type { FlatItem } from 'sailorcms/components/sailor/dnd/types.ts';
  import { saveCollection, restoreRevision } from './data.remote';
  import { revisionsKeep } from 'sailorcms/core/content/revision-policy';
  import { restoreCollectionItem } from '../../data.remote.js';
  import { goto, refreshAll } from '$app/navigation';
  import AlertTriangle from '@lucide/svelte/icons/alert-triangle';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';
  import { getDisplayTitle, plainTitle } from 'sailorcms/core/content/display';
  import { adminFieldLabel } from 'sailorcms/core/ui/field-text';
  import { MediaQuery, SvelteMap } from 'svelte/reactivity';
  import { useUnsavedChanges } from 'sailorcms/core/hooks/unsaved-changes.svelte';
  import { onMount, tick, untrack, type Component } from 'svelte';
  import PanelLeft from '@lucide/svelte/icons/panel-left';
  import X from '@lucide/svelte/icons/x';
  import SegmentedControl from 'sailorcms/components/sailor/SegmentedControl.svelte';
  import ListTree from '@lucide/svelte/icons/list-tree';
  import * as Sheet from 'sailorcms/components/ui/sheet/index.js';
  import HeaderActionButton from 'sailorcms/components/sailor/HeaderActionButton.svelte';
  import ItemsPanel from 'sailorcms/components/sailor/editor/ItemsPanel.svelte';
  import { setSlashBlocks } from 'sailorcms/components/sailor/editor/slash-blocks';
  import { neighbourItem } from 'sailorcms/components/sailor/editor/item-list.svelte';
  import { uiPreference, setUiPreference } from 'sailorcms/components/sailor/ui-preferences.svelte';
  import {
    isPower,
    inDialog,
    isTyping
  } from 'sailorcms/components/sailor/editor/editor-layout.svelte';
  import PropertySheet from 'sailorcms/components/sailor/editor/PropertySheet.svelte';
  import HomeSwitch from 'sailorcms/components/sailor/editor/HomeSwitch.svelte';
  import { homeCollections } from 'sailorcms/core/settings/home';
  import ItemHistory from 'sailorcms/components/sailor/editor/ItemHistory.svelte';
  import { provideShortcuts } from 'sailorcms/core/ui/shortcuts.svelte';

  const { data } = $props();

  const unsavedChanges = useUnsavedChanges(
    () => Object.keys(userChanges).length > 0 || blocksChanged
  );

  let formData: Record<string, any> = $state(untrack(() => buildFormData(data.page)));

  let submitting = $state(false);

  // Revisions: shown unless the collection template turns them off.
  // New (unsaved) items have no history yet, so the button is hidden until the
  // first save assigns an ID.
  const revisionsEnabled = $derived(
    !data.isNewItem &&
      revisionsKeep('collection', (data.collectionType as any)?.options?.revisions) !== null
  );
  const audienceConfig = getAudienceConfig();
  let revisionsDialogOpen = $state(false);

  // Publish a "history" handler to the admin layout's HeaderRevisionsButton so
  // the icon appears next to PayloadPreview. Page owns the dialog + restore
  // (because they touch local form state); layout just owns the button. $effect
  // is appropriate here because we're subscribing an external module-level
  // store to this page's lifecycle — clearing on unmount and re-publishing
  // when revision count changes.
  $effect(() => {
    if (revisionsEnabled) {
      headerRevisions.set(() => (revisionsDialogOpen = true), data.revisions?.length ?? 0);
    } else {
      headerRevisions.clear();
    }
    return () => headerRevisions.clear();
  });

  // Restore saves the revision back on the server, then overwrites local edit
  // state with the server's truth: after `refreshAll()` we re-init `formData` /
  // `blocks` from the refreshed `data.page`, bypassing the `untrack(...)` guard
  // that normally keeps in-progress edits safe from background data refreshes.
  async function handleRestoreRevision(id: string): Promise<boolean | void> {
    if (submitting) return false;
    submitting = true;
    try {
      const result = await restoreRevision({ id });
      if (!result.success) {
        toast.error(result.error || m.revisions_restore_failed());
        return false;
      }
      await refreshAll();
      resetFromPage();
      toast.success(m.revisions_restore_success());
      return true;
    } catch (err) {
      console.error('Restore error', err);
      toast.error(m.revisions_restore_failed());
      return false;
    } finally {
      submitting = false;
    }
  }

  // Soft-deleted item opened directly via its URL: surface a banner so editors
  // realise it's in recovery and can restore in one click.
  const isInRecovery = $derived(!data.isNewItem && !!data.page?.deleted_at);

  async function handleRestoreFromBanner() {
    try {
      const result = await restoreCollectionItem({
        collectionSlug: data.slug,
        itemId: data.page.id
      });
      if (toastResult(result, m.toast_item_restored, m.toast_restore_item_failed)) {
        await refreshAll();
      }
    } catch {
      toast.error(m.toast_restore_item_failed());
    }
  }

  // A save refused because someone else saved after this copy was loaded
  let conflict = $state<SaveConflict | null>(null);
  let conflictOpen = $state(false);
  let conflictNext: string | undefined;

  // Saves the item; `next` is the status to save with (Publish, Unpublish). The status on
  // screen only changes once the save succeeds. `overwrite` saves over someone else's save.
  async function handleSave(next?: string, overwrite = false) {
    if (submitting) return;

    submitting = true;
    try {
      // Prepare form data
      const formPayload = collectionPayload(
        { ...formData, ...(next ? { status: next } : {}) },
        blocks,
        groups
      );

      // Add SEO fields if SEO is enabled
      if (data.collectionType?.options?.seo) {
        const pageTitle = plainTitle(formData.title) || '';
        // canonical_url is intentionally absent — opt-in only. A guessed
        // self-canonical hurts more than it helps (cross-domain, alias paths,
        // localized variants), so leave it for the author to fill explicitly.
        const autoValues: Record<string, any> = {
          meta_title: pageTitle,
          meta_description: formData.excerpt || '',
          og_title: pageTitle,
          og_description: formData.excerpt || '',
          og_image: '',
          noindex: false
        };

        // Add SEO fields to formPayload
        Object.entries(autoValues).forEach(([key, autoValue]) => {
          const userValue = formData[key];
          let finalValue =
            userValue !== null && userValue !== undefined && userValue !== ''
              ? userValue
              : autoValue;

          formPayload[key] = finalValue;
        });
      }

      // Call remote function
      const result = await saveCollection({
        collectionSlug: data.slug,
        itemId: data.page.id,
        data: formPayload,
        locale: data.currentLocale ?? undefined,
        expected: overwrite || data.isNewItem ? null : (formData.updated_at ?? null)
      });

      if (result.success) {
        const wasNew = data.isNewItem;
        if (next) formData.status = next;
        toast.success(
          next === 'published'
            ? m.save_toast_published()
            : next === 'draft'
              ? m.save_toast_unpublished()
              : wasNew
                ? m.toast_collection_created()
                : m.toast_collection_saved(),
          { id: 'collection-save' }
        );
        userChanges = {};
        blocksChanged = false;
        // Empty groups weren't saved, so they go here too
        groups = groupsWithBlocks(groups, blocks);

        if (wasNew) {
          // First save of a new item — re-run the load once so headerActions
          // ("Create" → "Save") and isNewItem flip correctly.
          await refreshAll();
        } else if (result.item) {
          // Subsequent edits: merge server-side mutations onto formData.
          // result.item is the flat row only — file/array/block fields live
          // in their own tables and stay as-is.
          formData = { ...formData, ...result.item };
          if (result.tags) {
            for (const [key, fieldDef] of Object.entries(data.collectionType?.fields || {})) {
              if ((fieldDef as any).type === 'tags') {
                formData[key] = result.tags;
              }
            }
          }
          // Refresh server-loaded auxiliaries (most importantly `data.revisions`,
          // so the History dialog includes this save). The form's local
          // `formData`/`blocks` state is initialized with `untrack(...)` so it
          // won't be clobbered by the data refresh.
          void refreshAll();
        }
      } else if ('conflict' in result && result.conflict) {
        conflict = result.conflict;
        conflictNext = next;
        conflictOpen = true;
      } else {
        toast.error(result.error || m.toast_save_collection_failed(), { id: 'collection-save' });
      }
    } catch (error) {
      console.error('Save error:', error);
      toast.error(m.toast_save_collection_failed(), { id: 'collection-save' });
    } finally {
      submitting = false;
    }
  }

  async function overwriteConflict() {
    await handleSave(conflictNext, true);
    conflictOpen = false;
  }

  async function discardForConflict() {
    await refreshAll();
    resetFromPage();
    conflictOpen = false;
  }

  // Their save is the newest revision; the dialog shows what it changed
  async function showConflictChanges() {
    await refreshAll();
    conflictOpen = false;
    revisionsDialogOpen = true;
  }

  // Block picker: where the new block goes, null meaning at the end
  let pickerOpen = $state(false);
  let insertAfter = $state<number | null>(null);
  // Set when adding after a group's last block but outside the group
  let insertOutside = $state(false);
  // Set when adding into an empty group
  let insertInto = $state<string | null>(null);
  // Page route: the block last opened from it, and which blocks are in focus
  let activeBlock = $state<string | null>(null);
  const focus = new BlockFocus();
  const blockStates = new SvelteMap<string, boolean>(); // false = collapsed
  // Phones start with everything folded to one row. Power editing folds the blocks and
  // keeps one open at a time; Details starts open there
  const power = $derived(isPower());
  const phone = new MediaQuery('max-width: 767px', false);
  const isOpen = (id: string) =>
    blockStates.get(id) ?? (!phone.current && (id === DETAILS_ID || !power));

  const itemsName = $derived(data.collectionType.name.plural);

  // J and K walk the same list, so a search in the panel narrows them too
  async function stepItem(dir: -1 | 1) {
    if (!data.page?.id) return;
    const id = await neighbourItem(data.slug, data.page.id, dir);
    if (id) goto(`/sailor/collections/${data.slug}/${id}`);
  }
  let showSeo = $state(false);

  function setOpen(id: string, open: boolean) {
    if (open && power && id !== DETAILS_ID) {
      for (const stop of stops) {
        if (stop.id !== id && stop.id !== DETAILS_ID) blockStates.set(stop.id, false);
      }
    }
    blockStates.set(id, open);
  }
  // Blocks waiting for the remove confirmation
  let removing = $state<string[]>([]);
  let removeOpen = $state(false);

  // svelte-ignore state_referenced_locally
  let blocks = $state(untrack(() => buildBlocksFromPage(data.page)));
  // svelte-ignore state_referenced_locally
  let groups = $state<EditorGroup[]>(untrack(() => buildGroupsFromPage(data.page)));

  // Initialize available blocks from data
  let availableBlocks = $derived((data.availableBlocks || []) as BlockOption[]);
  const templateFor = (slug: string | undefined) => availableBlocks.find((b) => b.slug === slug);

  // Merge blocks + groups into the single flat list the nestable DnD consumes
  // (block.parent_id = its group id). See core/content/block-groups.ts.
  let dragDropData = $derived(toDndItems(blocks, groups, availableBlocks));

  // Only blocks may be nested, and only into groups — never group-in-group,
  // never a block accepting children.
  function canAcceptChild(dragged: FlatItem, target: FlatItem): boolean {
    return (dragged as any).kind === 'block' && (target as any).kind === 'group';
  }

  // A saved item of a collection that can hold the home page offers to become it
  const canBeHome = $derived(
    !data.isNewItem && !!data.page?.id && homeCollections().includes(data.slug)
  );

  // Fields by where they show: the main column or the sidebar
  const mainFields = $derived(
    Object.entries(data.collectionType?.fields || {})
      .filter(([fieldName, fieldConfig]) => {
        const config = fieldConfig as Record<string, any>;
        return fieldName !== 'blocks' && config.position === 'main' && !config.hidden;
      })
      .sort(([, a], [, b]) => {
        const aOrder = (a as any).order || 0;
        const bOrder = (b as any).order || 0;
        return aOrder - bOrder;
      })
  );

  const sidebarFields = $derived(
    Object.entries(data.collectionType?.fields || {})
      .filter(([fieldName, fieldConfig]) => {
        const config = fieldConfig as Record<string, any>;
        // Exclude SEO fields as they're handled by the SEO component
        const seoFields = [
          'meta_title',
          'meta_description',
          'og_title',
          'og_description',
          'og_image',
          'canonical_url',
          'noindex'
        ];
        return (
          fieldName !== 'blocks' &&
          !seoFields.includes(fieldName) &&
          !(publishing && fieldName === 'status') &&
          (!config.position || config.position === 'sidebar') &&
          !config.hidden
        );
      })
      .sort(([, a], [, b]) => {
        const aOrder = (a as any).order || 0;
        const bOrder = (b as any).order || 0;
        return aOrder - bOrder;
      })
  );

  // Blocks in display order (groups flattened away), as the route and focus mode see them
  const orderedBlocks = $derived(dragDropData.filter((item) => item.kind !== 'group'));

  // The side panel: the page route, once there are blocks to move between, or the
  // collection's items. One toggle for it, remembered per user, and a switch inside for
  // which it shows. A column on wide screens, a sheet on smaller ones. Unset, it opens
  // for pages with blocks. Leaving the route ends any focus, which only it can clear.
  const routeUseful = $derived(data.hasBlocks && orderedBlocks.length > 1);
  const sideView = $derived<'route' | 'items'>(
    routeUseful ? (uiPreference('side_panel_view') ?? 'route') : 'items'
  );
  const sideOpen = $derived(uiPreference('side_panel') ?? routeUseful);
  let sideSheet = $state(false);
  const wideScreen = () => matchMedia('(min-width: 80rem)').matches;

  function setSideView(view: 'route' | 'items') {
    if (view === 'items') focus.clear();
    setUiPreference('side_panel_view', view);
  }

  function toggleSide() {
    if (!wideScreen()) {
      sideSheet = !sideSheet;
      return;
    }
    if (sideOpen) focus.clear();
    setUiPreference('side_panel', !sideOpen);
  }

  function showSide(view: 'route' | 'items') {
    setSideView(view);
    if (!wideScreen()) sideSheet = true;
    else if (!sideOpen) setUiPreference('side_panel', true);
  }
  const blockById = $derived(new Map(orderedBlocks.map((item) => [item.id, item])));

  // With blocks, the main fields become the first stop on the page, a "Details" card
  const hasDetails = $derived(
    data.hasBlocks && (mainFields.length > 0 || (power && sidebarFields.length > 0))
  );
  const offset = $derived(hasDetails ? 1 : 0);

  function blockSummary(item: FlatItem): string {
    const title = getDisplayTitle(item.content || {}, templateFor(item.blockType) || {});
    return title === 'Untitled' ? '' : title;
  }

  const stops = $derived<RouteStop[]>([
    ...(hasDetails
      ? [
          {
            id: DETAILS_ID,
            name: m.editor_details_title(),
            summary:
              plainTitle(formData.title) ||
              new Intl.ListFormat(getUserLocale(), { type: 'conjunction' }).format(
                mainFields.map(([key, field]) => adminFieldLabel(key, field as Record<string, any>))
              ),
            icon: FileText,
            group: null
          }
        ]
      : []),
    ...orderedBlocks.map((item) => ({
      id: item.id,
      name: templateFor(item.blockType)?.name || item.blockType,
      summary: blockSummary(item),
      icon: blockIcon(templateFor(item.blockType)),
      group: item.parent_id ?? null
    }))
  ]);
  // Groups with no blocks yet, each after the block before it (or Details, or first)
  const emptyGroups = $derived.by(() => {
    const out: { id: string; after: string | null }[] = [];
    let after: string | null = hasDetails ? DETAILS_ID : null;
    for (const item of dragDropData) {
      if (item.kind !== 'group') after = item.id;
      else if (!dragDropData.some((child) => child.parent_id === item.id))
        out.push({ id: item.id, after });
    }
    return out;
  });
  // The side the editor views the page as (null: everyone); what it won't see is left out
  let viewingAs = $state<string | null>(null);
  const unseen = $derived.by(() => {
    const out = new Set<string>();
    if (!viewingAs) return out;
    const groups = new Map(
      dragDropData.filter((item) => item.kind === 'group').map((item) => [item.id, item])
    );
    for (const item of orderedBlocks) {
      const group = item.parent_id ? groups.get(item.parent_id) : null;
      if (
        !shownTo(item.content?.audiences, viewingAs) ||
        (group && !shownTo((group as any).audiences, viewingAs))
      ) {
        out.add(item.id);
      }
    }
    return out;
  });
  // In the editor: those blocks, and groups the side doesn't see at all
  const unseenNodes = $derived.by(() => {
    if (!viewingAs) return unseen;
    const out = new Set(unseen);
    for (const item of dragDropData) {
      if (item.kind !== 'group') continue;
      const members = orderedBlocks.filter((block) => block.parent_id === item.id);
      if (
        !shownTo((item as any).audiences, viewingAs) ||
        (members.length > 0 && members.every((block) => unseen.has(block.id)))
      ) {
        out.add(item.id);
      }
    }
    return out;
  });
  const stopPosition = $derived(new Map(stops.map((stop, i) => [stop.id, i + 1])));

  // Focus mode: the focused stops, with each run of hidden ones folded into one row
  const focusRows = $derived.by(() => {
    const rows: ({ stop: RouteStop } | { hidden: RouteStop[] })[] = [];
    let hidden: RouteStop[] = [];
    for (const stop of stops) {
      if (!focus.has(stop.id)) {
        hidden.push(stop);
        continue;
      }
      if (hidden.length) rows.push({ hidden });
      hidden = [];
      rows.push({ stop });
    }
    if (hidden.length) rows.push({ hidden });
    return rows;
  });

  // insertAfter counts blocks; -1 means before the first one, right after Details
  const pickerWhere = $derived.by(() => {
    if (insertInto) return m.editor_picker_where_in_group();
    if (insertAfter === null) return orderedBlocks.length ? m.editor_picker_where_end() : undefined;
    if (insertOutside) return m.editor_picker_where_group();
    const stop = stops[insertAfter + offset];
    return m.editor_picker_where({ position: insertAfter + offset + 1, name: stop?.name ?? '' });
  });

  function openPicker(after: number | null = null, outside = false) {
    insertAfter = after;
    insertOutside = outside;
    insertInto = null;
    pickerOpen = true;
  }

  function openPickerInto(group: string) {
    insertAfter = null;
    insertOutside = false;
    insertInto = group;
    pickerOpen = true;
  }

  // A group is offered with the blocks wherever one can go: on the page, not in a group
  const GROUP_SLUG = '__group';
  const pickerBlocks = $derived.by(() => {
    const after = insertAfter === null ? null : orderedBlocks[insertAfter];
    const inGroup = !!insertInto || (!insertOutside && !!after?.parent_id);
    if (!blockGroupsEnabled || inGroup) return availableBlocks;
    return [
      ...availableBlocks,
      {
        slug: GROUP_SLUG,
        name: m.block_group_label(),
        description: m.editor_picker_group_hint(),
        icon: Group as unknown as Component,
        fields: {}
      }
    ];
  });

  // `/` on an empty line of rich text adds a block below the one it's in
  setSlashBlocks((from) => {
    if (!availableBlocks.length) return false;
    const id = from.closest('[id^="block-"]')?.id.slice('block-'.length);
    if (!id) return false;
    openPicker(id === DETAILS_ID ? -1 : orderedBlocks.findIndex((block) => block.id === id));
    return true;
  });

  async function revealBlock(id: string) {
    await tick();
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    document
      .getElementById(`block-${id}`)
      ?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
  }

  function openBlock(id: string) {
    if (focus.active) focus.add(id);
    activeBlock = id;
    setOpen(id, true);
    revealBlock(id);
  }
  // Track form changes for unsaved changes warning
  let userChanges: Record<string, any> = $state({});
  let blocksChanged = $state(false);

  // Re-initialize form state when the user switches locale via the pill nav.
  // Without this, formData stays bound to the locale we mounted with — the
  // outer `untrack(...)` deliberately blocks `data.page` from auto-refreshing
  // formData on save round-trips (otherwise saves would clobber in-progress
  // edits). A locale switch IS a "new identity" though, so we track
  // `data.currentLocale` specifically and rebuild form state on change.
  // `untrack` captures the initial value without subscribing — the $effect
  // body re-reads `data.currentLocale` each tick to compare.
  let lastLoadedLocale = untrack(() => data.currentLocale);
  $effect(() => {
    if (data.currentLocale !== lastLoadedLocale) {
      lastLoadedLocale = data.currentLocale;
      resetFromPage();
    }
  });

  // Back to the item as loaded: after a restore, a locale switch, or discarding changes
  function resetFromPage() {
    formData = buildFormData(data.page);
    blocks = buildBlocksFromPage(data.page);
    groups = buildGroupsFromPage(data.page);
    userChanges = {};
    blocksChanged = false;
    focus.clear();
    activeBlock = null;
  }

  // Handle title changes (no longer auto-generates slug)
  function setField(fieldName: string, value: any) {
    formData[fieldName] = value;
    userChanges[fieldName] = value;
  }

  // A new block lands right after the chosen one, inside the same group, or at the end
  function handleAddBlock(blockType: string) {
    if (blockType === GROUP_SLUG) return handleAddGroup();
    const template = templateFor(blockType);
    if (!template?.fields) {
      console.error('No schema found for block type:', blockType);
      return;
    }

    const after = insertAfter === null ? null : orderedBlocks[insertAfter];
    const block: FlatItem = {
      id: generateUUID(),
      kind: 'block',
      parent_id: insertInto ?? (insertOutside ? null : (after?.parent_id ?? null)),
      name: template.name,
      blockType,
      content: {},
      blockSchema: template.fields,
      sort: 0
    };
    const items = [...dragDropData];
    items.splice(insertAt(items), 0, block);
    handleDragDropDataChange(items);

    insertAfter = null;
    insertOutside = false;
    insertInto = null;
    openBlock(block.id);
  }

  // Where the picker's choice goes in the flat list: into the group, after the chosen
  // block, first (after Details), or at the end
  function insertAt(items: FlatItem[]) {
    if (insertInto) return items.findIndex((item) => item.id === insertInto) + 1;
    if (insertAfter === null) return items.length;
    const after = orderedBlocks[insertAfter];
    return after ? items.findIndex((item) => item.id === after.id) + 1 : 0;
  }

  // An empty group, filled from its own "Add a block" or by dragging blocks in
  function handleAddGroup() {
    const group = makeGroup(0);
    const items = [...dragDropData];
    items.splice(insertAt(items), 0, {
      ...group,
      kind: 'group',
      parent_id: null,
      sort: 0
    } as FlatItem);
    handleDragDropDataChange(items);
    insertAfter = null;
    insertOutside = false;
  }

  function handleUpdateBlockContent(id: string, content: Record<string, unknown>) {
    const updatedBlocks = updateBlockContent(blocks, id, content);
    blocks = [
      ...updatedBlocks.map((block) => ({
        ...block,
        blockSchema:
          (block as any).blockSchema ||
          availableBlocks.find((b) => b.slug === block.blockType)?.fields
      }))
    ];
    blocksChanged = true;
  }

  // Removing asks first; the blocks only go for good when the item is saved
  function askRemove(...ids: string[]) {
    removing = ids;
    removeOpen = true;
  }

  function confirmRemove() {
    const ids = new Set(removing);
    focus.remove(...ids);
    if (activeBlock && ids.has(activeBlock)) activeBlock = null;
    blocks = blocks.filter((block: any) => !ids.has(block.id));
    blocksChanged = true;
    removeOpen = false;
    removing = [];
  }

  // Focused blocks, for removing them in one go
  const focusedBlocks = $derived(orderedBlocks.filter((item) => focus.has(item.id)));

  function toggleBlockCollapse(id: string) {
    setOpen(id, !isOpen(id));
  }

  const allOpen = $derived(stops.every((stop) => isOpen(stop.id)));

  function setAllOpen(open: boolean) {
    for (const stop of stops) blockStates.set(stop.id, open);
  }

  // Open the next or previous stop
  function stepBlock(dir: 1 | -1) {
    const visible = focus.active ? stops.filter((s) => focus.has(s.id)) : stops;
    if (!visible.length) return;
    const at = visible.findIndex((s) => s.id === activeBlock);
    const next =
      at === -1
        ? visible[dir === 1 ? 0 : visible.length - 1]
        : visible[Math.min(Math.max(at + dir, 0), visible.length - 1)];
    openBlock(next.id);
  }

  // A block and the others in its container (the page or its group), in order
  function siblingsOf(id: string) {
    const item = blockById.get(id);
    if (!item) return null;
    const parent = item.parent_id ?? null;
    const siblings = dragDropData.filter((i) => (i.parent_id ?? null) === parent);
    return { parent, siblings, at: siblings.findIndex((i) => i.id === id) };
  }

  // Swap a block with its neighbour in the same container
  function moveBlock(id: string, dir: 1 | -1) {
    const found = siblingsOf(id);
    if (!found) return;
    const { parent, siblings, at: from } = found;
    const to = from + dir;
    if (to < 0 || to >= siblings.length) return;
    [siblings[from], siblings[to]] = [siblings[to], siblings[from]];
    const sortOf = new Map(siblings.map((sibling, i) => [sibling.id, i]));
    blocks = blocks.map((b: any) => (sortOf.has(b.id) ? { ...b, sort: sortOf.get(b.id) } : b));
    if (!parent)
      groups = groups.map((g) => (sortOf.has(g.id) ? { ...g, sort: sortOf.get(g.id)! } : g));
    blocksChanged = true;
    revealBlock(id);
  }

  /**
   * Move a block next to another stop on the page route: before or after a
   * block (joining its group, if any), first into a group, or before or after
   * a whole group. A group moves with its blocks, before or after the top-level
   * stop the target is or sits in. Dropping after the details card puts it first.
   * The page stays where it is: the move is made from the route, which already
   * shows it.
   */
  function placeBlock(id: string, targetId: string, where: 'before' | 'after' | 'into') {
    const moving = dragDropData.find((item) => item.id === id);
    if (!moving || id === targetId) return;
    if (moving.kind === 'group') return placeGroup(id, targetId, where);
    if (moving.kind !== 'block') return;
    const items = dragDropData.filter((item) => item.id !== id);
    let at: number;
    let parent: string | null = null;

    if (targetId === DETAILS_ID) {
      at = 0;
    } else {
      const target = items.find((item) => item.id === targetId);
      if (!target) return;
      at = items.indexOf(target);
      if (target.kind === 'group') {
        if (where === 'into') {
          parent = target.id;
          at += 1;
        } else if (where === 'after') {
          // Past the group's own blocks
          while (items[at + 1]?.parent_id === target.id) at++;
          at += 1;
        }
      } else {
        parent = target.parent_id ?? null;
        if (where === 'after') at += 1;
      }
    }

    items.splice(at, 0, { ...moving, parent_id: parent });
    handleDragDropDataChange(items);
  }

  function placeGroup(id: string, targetId: string, where: 'before' | 'after' | 'into') {
    const chunk = dragDropData.filter((item) => item.id === id || item.parent_id === id);
    const moved = new Set(chunk.map((item) => item.id));
    if (moved.has(targetId)) return;
    const items = dragDropData.filter((item) => !moved.has(item.id));
    let at = 0;
    if (targetId !== DETAILS_ID) {
      const hit = items.find((item) => item.id === targetId);
      // Groups don't nest: a block in a group stands for its group
      const target = hit?.parent_id ? items.find((item) => item.id === hit.parent_id) : hit;
      if (!target) return;
      at = items.indexOf(target);
      if (where === 'after') {
        while (items[at + 1]?.parent_id === target.id) at++;
        at += 1;
      }
    }
    items.splice(at, 0, ...chunk);
    handleDragDropDataChange(items);
  }

  // A copy lands right below the original, in the same container
  function duplicateBlock(id: string) {
    const at = dragDropData.findIndex((item) => item.id === id);
    if (at === -1) return;
    const source = dragDropData[at];
    const copy: FlatItem = {
      ...source,
      id: generateUUID(),
      content: copyBlockContent($state.snapshot(source.content) ?? {})
    };
    const items = [...dragDropData];
    items.splice(at + 1, 0, copy);
    handleDragDropDataChange(items);
    openBlock(copy.id);
  }

  // The block being worked on: the one last opened, while it's open, else the only open one
  const currentBlock = $derived.by(() => {
    if (activeBlock && blockById.has(activeBlock) && isOpen(activeBlock)) return activeBlock;
    const open = orderedBlocks.filter((item) => isOpen(item.id));
    return open.length === 1 ? open[0].id : null;
  });
  // What bulk actions apply to: the blocks in focus, else the current block
  const targetBlocks = $derived(
    focusedBlocks.length ? focusedBlocks.map((item) => item.id) : currentBlock ? [currentBlock] : []
  );

  // Where something new goes: after the current block, or first when Details is open alone
  function insertIndex(): number | null {
    if (currentBlock) return orderedBlocks.findIndex((item) => item.id === currentBlock);
    if (activeBlock === DETAILS_ID) return -1;
    return null;
  }

  function addBlockHere(slug: string) {
    insertAfter = insertIndex();
    insertOutside = false;
    insertInto = null;
    rememberBlock(slug);
    handleAddBlock(slug);
  }

  // Copies land below their originals and join the focus, so they show
  function duplicateBlocks(ids: string[]) {
    if (ids.length === 1) return duplicateBlock(ids[0]);
    const items = [...dragDropData];
    const copies: string[] = [];
    for (const id of ids) {
      const at = items.findIndex((item) => item.id === id);
      if (at === -1) continue;
      const copy: FlatItem = {
        ...items[at],
        id: generateUUID(),
        content: copyBlockContent($state.snapshot(items[at].content) ?? {})
      };
      items.splice(at + 1, 0, copy);
      copies.push(copy.id);
    }
    handleDragDropDataChange(items);
    if (focus.active) focus.add(...copies);
  }

  // One new group where the first of them was, holding them in page order. Blocks already
  // in a group stay where they are.
  function groupBlocks(ids: string[]) {
    const chosen = new Set(ids.filter((id) => blockById.has(id) && !blockById.get(id)!.parent_id));
    if (!chosen.size) return;
    if (chosen.size === 1) return handleGroupBlock([...chosen][0]);
    const first = dragDropData.findIndex((item) => chosen.has(item.id));
    const at = dragDropData.slice(0, first).filter((item) => !chosen.has(item.id)).length;
    const group = makeGroup(0);
    const items = dragDropData.filter((item) => !chosen.has(item.id));
    items.splice(
      at,
      0,
      { ...group, kind: 'group', parent_id: null, sort: 0 } as FlatItem,
      ...dragDropData
        .filter((item) => chosen.has(item.id))
        .map((item) => ({ ...item, parent_id: group.id }))
    );
    handleDragDropDataChange(items);
  }

  function clipboardBlocks(ids: string[]): ClipboardBlock[] {
    return ids.flatMap((id) => {
      const item = blockById.get(id);
      return item?.blockType
        ? [{ blockType: item.blockType, content: $state.snapshot(item.content) ?? {} }]
        : [];
    });
  }

  async function copyBlocks(ids: string[]) {
    try {
      await navigator.clipboard.writeText(blocksToClipboard(clipboardBlocks(ids)));
      toast.success(m.toast_blocks_copied({ count: ids.length }));
    } catch {
      toast.error(m.toast_blocks_clipboard_failed());
    }
  }

  // Pasted blocks go after the current one; types this page can't hold are left out
  function pasteBlocks(pasted: ClipboardBlock[]) {
    const usable = pasted.filter((block) => templateFor(block.blockType)?.fields);
    if (!usable.length) return toast.error(m.toast_blocks_paste_none());
    const after = currentBlock ? blockById.get(currentBlock) : undefined;
    const items = [...dragDropData];
    const at = after
      ? items.findIndex((item) => item.id === after.id) + 1
      : activeBlock === DETAILS_ID
        ? 0
        : items.length;
    const added: FlatItem[] = usable.map((block) => {
      const template = templateFor(block.blockType)!;
      return {
        id: generateUUID(),
        kind: 'block',
        parent_id: after?.parent_id ?? null,
        name: template.name,
        blockType: block.blockType,
        content: copyBlockContent(block.content),
        blockSchema: template.fields,
        sort: 0
      };
    });
    items.splice(at, 0, ...added);
    handleDragDropDataChange(items);
    toast.success(m.toast_blocks_pasted({ count: added.length }));
    openBlock(added[0].id);
  }

  async function pasteFromClipboard() {
    try {
      const pasted = blocksFromClipboard(await navigator.clipboard.readText());
      if (pasted) pasteBlocks(pasted);
      else toast.error(m.toast_blocks_paste_none());
    } catch {
      toast.error(m.toast_blocks_clipboard_failed());
    }
  }

  // Ctrl+C and Ctrl+V outside the fields copy and paste whole blocks; selected text and
  // anything typed into a field copy and paste as usual
  function handleCopy(e: ClipboardEvent) {
    if (!data.hasBlocks || isTyping(e) || inDialog(e) || !targetBlocks.length) return;
    if (window.getSelection()?.toString()) return;
    e.preventDefault();
    e.clipboardData?.setData('text/plain', blocksToClipboard(clipboardBlocks(targetBlocks)));
    toast.success(m.toast_blocks_copied({ count: targetBlocks.length }));
  }

  function handlePaste(e: ClipboardEvent) {
    if (!data.hasBlocks || isTyping(e) || inDialog(e)) return;
    const pasted = blocksFromClipboard(e.clipboardData?.getData('text/plain') ?? '');
    if (!pasted) return;
    e.preventDefault();
    pasteBlocks(pasted);
  }

  // Alt+Up/Down steps between blocks, Alt+Shift+Up/Down moves one. They act on the block
  // you're working in (even mid-sentence), else the one last opened.
  function handleShortcuts(e: KeyboardEvent) {
    const plain = !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey;
    if (e.key === 'Escape' && plain && focus.active && !isTyping(e) && !inDialog(e)) {
      e.preventDefault();
      focus.clear();
      return;
    }
    if ((e.key === 'j' || e.key === 'k') && plain && !isTyping(e) && !inDialog(e)) {
      e.preventDefault();
      stepItem(e.key === 'j' ? 1 : -1);
      return;
    }
    const dir = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    if (!dir || !e.altKey || e.ctrlKey || e.metaKey || !data.hasBlocks || inDialog(e)) return;
    const target = e.target as HTMLElement | null;
    const here = target?.closest?.('[id^="block-"]')?.id.slice('block-'.length);
    if (here) activeBlock = here;
    e.preventDefault();
    if (e.shiftKey) {
      if (activeBlock) moveBlock(activeBlock, dir);
    } else {
      stepBlock(dir);
    }
  }

  // Handle drag and drop data changes — split the flat list back into blocks
  // (with group_id + container-relative sort) and groups.
  function handleDragDropDataChange(updatedData: FlatItem[]) {
    const next = fromDndItems(updatedData, blocks as any, groups);
    blocks = next.blocks.map((block) => ({
      ...block,
      content: block.content || {},
      blockSchema:
        block.blockSchema || availableBlocks.find((b) => b.slug === block.blockType)?.fields
    }));
    groups = next.groups;
    blocksChanged = true;
  }

  // Wrap a single (ungrouped) block in a fresh group: the group takes the
  // block's root position, the block becomes its first child. Other blocks are
  // then dragged in.
  function handleGroupBlock(blockId: string) {
    const block = blocks.find((b: any) => b.id === blockId);
    if (!block || block.group_id) return;
    const newGroup = makeGroup(block.sort ?? 0);
    blocks = blocks.map((b: any) =>
      b.id === blockId ? { ...b, group_id: newGroup.id, sort: 0 } : b
    );
    groups = [...groups, newGroup];
    blocksChanged = true;
  }

  function handleGroupConfigChange(groupId: string, patch: Record<string, any>) {
    groups = groups.map((g) => (g.id === groupId ? { ...g, ...patch } : g));
    blocksChanged = true;
  }

  function handleRemoveGroup(groupId: string) {
    // Orphan children back to root rather than deleting them with the group.
    blocks = blocks.map((b: any) => (b.group_id === groupId ? { ...b, group_id: null } : b));
    groups = groups.filter((g) => g.id !== groupId);
    blocksChanged = true;
  }

  // A group is a header row with its blocks below behind a bar, as on the page route.
  // NestedList wraps them (see its nestedGroups); spacing is container `gap`.
  const isGroupNode = (node: any) => node?.kind === 'group';
  const groupOuterClass = () => 'flex flex-col gap-3';

  // Publishing: when the status offers draft and published, the header's buttons and status
  // menu handle it and the field leaves the settings
  const statuses = $derived<string[]>(
    ((data.collectionType?.fields as any)?.status?.options ?? []).map((o: any) =>
      typeof o === 'string' ? o : o.value
    )
  );
  const publishing = $derived(statuses.includes('draft') && statuses.includes('published'));
  const unsaved = $derived(Object.keys(userChanges).length + (blocksChanged ? 1 : 0));

  // Ctrl+K: what this editor can do, the open block and the focused ones first
  const commands = $derived.by(() => {
    const list: PaletteCommand[] = [];
    const page = m.palette_group_page();
    const blocksOn = data.hasBlocks;
    const current = currentBlock ? blockById.get(currentBlock) : undefined;

    if (focusedBlocks.length) {
      const ids = focusedBlocks.map((item) => item.id);
      const group = m.palette_group_selected({ count: ids.length });
      const count = { count: ids.length };
      list.push(
        {
          id: 'sel-duplicate',
          group,
          icon: CopyPlus,
          label: m.editor_blocks_duplicate_focused(count),
          run: () => duplicateBlocks(ids)
        },
        ...(blockGroupsEnabled
          ? [
              {
                id: 'sel-group',
                group,
                icon: Group,
                label: m.editor_blocks_group_focused(count),
                run: () => groupBlocks(ids)
              }
            ]
          : []),
        {
          id: 'sel-copy',
          group,
          icon: Copy,
          keys: 'Ctrl C',
          label: m.editor_blocks_copy_focused(count),
          run: () => copyBlocks(ids)
        },
        {
          id: 'sel-remove',
          group,
          icon: Trash2,
          label: m.editor_blocks_remove_focused(count),
          run: () => askRemove(...ids)
        },
        {
          id: 'sel-clear',
          group,
          icon: Eye,
          label: m.editor_route_show_all(),
          run: () => focus.clear()
        }
      );
    } else if (current) {
      const id = current.id;
      const place = siblingsOf(id);
      const group = m.palette_group_block({ name: templateFor(current.blockType)?.name ?? '' });
      list.push(
        ...(place && place.at > 0
          ? [
              {
                id: 'block-up',
                group,
                icon: ArrowUp,
                keys: 'Alt Shift ↑',
                label: m.editor_block_move_up(),
                run: () => moveBlock(id, -1)
              }
            ]
          : []),
        ...(place && place.at < place.siblings.length - 1
          ? [
              {
                id: 'block-down',
                group,
                icon: ArrowDown,
                keys: 'Alt Shift ↓',
                label: m.editor_block_move_down(),
                run: () => moveBlock(id, 1)
              }
            ]
          : []),
        {
          id: 'block-duplicate',
          group,
          icon: CopyPlus,
          label: m.editor_block_duplicate(),
          run: () => duplicateBlock(id)
        },
        ...(blockGroupsEnabled && !current.parent_id
          ? [
              {
                id: 'block-group',
                group,
                icon: Group,
                label: m.block_group_wrap_block(),
                run: () => handleGroupBlock(id)
              }
            ]
          : []),
        {
          id: 'block-copy',
          group,
          icon: Copy,
          keys: 'Ctrl C',
          label: m.palette_copy(),
          run: () => copyBlocks([id])
        },
        {
          id: 'block-remove',
          group,
          icon: Trash2,
          label: m.editor_block_remove(),
          run: () => askRemove(id)
        }
      );
    }

    list.push({
      id: 'save',
      group: page,
      icon: Save,
      keys: 'Ctrl S',
      label: m.common_save(),
      run: () => handleSave()
    });
    if (publishing) {
      list.push(
        formData.status === 'published'
          ? {
              id: 'unpublish',
              group: page,
              icon: EyeOff,
              label: m.save_unpublish(),
              run: () => handleSave('draft')
            }
          : {
              id: 'publish',
              group: page,
              icon: Upload,
              label: m.save_publish(),
              run: () => handleSave('published')
            }
      );
    }
    if (blocksOn && availableBlocks.length) {
      list.push(
        {
          id: 'add',
          group: page,
          icon: Plus,
          label: m.editor_blocks_add_button(),
          run: () => openPicker(insertIndex())
        },
        {
          id: 'paste',
          group: page,
          icon: ClipboardPaste,
          keys: 'Ctrl V',
          label: m.palette_paste(),
          run: pasteFromClipboard
        }
      );
    }
    if (blocksOn && stops.length) {
      list.push({
        id: 'fold-all',
        group: page,
        icon: allOpen ? ChevronsDownUp : ChevronsUpDown,
        label: allOpen ? m.editor_blocks_close_all() : m.editor_blocks_open_all(),
        run: () => setAllOpen(!allOpen)
      });
    }
    list.push({
      id: 'side',
      group: page,
      icon: PanelLeft,
      label: sideOpen ? m.editor_side_hide() : m.editor_side_show(),
      run: toggleSide
    });
    if (routeUseful) {
      list.push(
        {
          id: 'side-route',
          group: page,
          icon: ListTree,
          label: m.editor_route_show(),
          run: () => showSide('route')
        },
        {
          id: 'side-items',
          group: page,
          icon: PanelLeft,
          label: m.editor_items_show({ name: itemsName.toLowerCase() }),
          run: () => showSide('items')
        }
      );
    }
    if (data.collectionType?.options?.seo) {
      list.push({
        id: 'seo',
        group: page,
        icon: Globe,
        label: showSeo ? m.editor_seo_hide() : m.editor_seo_show(),
        run: () => (showSeo = !showSeo)
      });
    }

    if (blocksOn) {
      const group = m.palette_group_add();
      for (const block of availableBlocks) {
        list.push({
          id: `add-${block.slug}`,
          group,
          icon: blockIcon(block),
          label: m.editor_picker_add({ name: block.name }),
          keywords: [block.category ?? '', block.description ?? ''],
          run: () => addBlockHere(block.slug)
        });
      }
      const goto = m.palette_group_goto();
      stops.forEach((stop, i) => {
        const block = blockById.get(stop.id);
        list.push({
          id: `goto-${stop.id}`,
          group: goto,
          icon: block ? blockIcon(templateFor(block.blockType)) : FileText,
          label: `${i + 1}. ${stop.name}`,
          hint: stop.summary,
          run: () => openBlock(stop.id)
        });
      });
    }
    return list;
  });

  onMount(() => palette.provide(() => commands));

  // The editor's own keys, in the shortcuts dialog while it's open
  onMount(() =>
    provideShortcuts('editor', () => ({
      title: m.shortcuts_editing(),
      shortcuts: [
        ...(data.isNewItem ? [] : [{ keys: ['J', 'K'], label: m.editor_key_items() }]),
        ...(data.hasBlocks
          ? [
              { keys: ['Alt ↑', 'Alt ↓'], label: m.editor_key_step() },
              { keys: ['Alt Shift ↑', 'Alt Shift ↓'], label: m.editor_key_move() },
              { keys: ['Click'], label: m.editor_key_route_click() },
              { keys: ['Esc'], label: m.editor_key_show_all() },
              { keys: ['/'], label: m.editor_key_slash() },
              { keys: ['Ctrl C'], label: m.editor_key_copy() },
              { keys: ['Ctrl V'], label: m.editor_key_paste() }
            ]
          : [])
      ]
    }))
  );
</script>

<svelte:window onkeydown={handleShortcuts} oncopy={handleCopy} onpaste={handlePaste} />

<svelte:head>
  <title
    >{data.isNewItem ? 'Create' : 'Edit'} {data.collectionType.name.singular} - Sailor CMS</title
  >
</svelte:head>

{#snippet fieldList(list: [string, unknown][], variant: 'main' | 'sidebar' | 'default')}
  {#each list as [fieldName, fieldConfig] (fieldName)}
    <FieldRenderer
      field={fieldConfig as Record<string, any>}
      value={formData[fieldName]}
      fieldKey={fieldName}
      titleValue={fieldName === 'slug' ? formData.title : null}
      {variant}
      entityType="collection_{data.slug}"
      onChange={(value) => setField(fieldName, value)}
    />
  {/each}
{/snippet}

{#snippet blockCard(item: FlatItem, dragHandleAttributes?: Record<string, any>, isDragging = false)}
  {@const blockTemplate = templateFor(item.blockType)}
  {@const visibleEntries = Object.entries(blockTemplate?.fields || {}).filter(
    ([, c]) => !(c as Record<string, any>).hidden
  )}
  <BlockCard
    id="block-{item.id}"
    index={stopPosition.get(item.id)}
    title={blockTemplate?.name || item.blockType}
    summary={blockSummary(item)}
    open={isOpen(item.id)}
    active={!focus.active && activeBlock === item.id}
    foldable={visibleEntries.length > 0}
    onToggle={() => toggleBlockCollapse(item.id)}
    onDuplicate={() => duplicateBlock(item.id)}
    onGroup={blockGroupsEnabled && !item.parent_id ? () => handleGroupBlock(item.id) : undefined}
    onRemove={() => askRemove(item.id)}
    dragAttributes={dragHandleAttributes && withoutTouch(dragHandleAttributes)}
    touchHandle={dragHandleAttributes}
    {isDragging}
    dense={power}
    icon={blockIcon(blockTemplate)}
    audiences={audienceLabels(audienceConfig, item.content.audiences)}
  >
    {#snippet settings()}
      <SettingsPopover title={m.editor_block_settings()}>
        <AnchorField
          value={item.content.anchor}
          onChange={(anchor) => handleUpdateBlockContent(item.id, { ...item.content, anchor })}
        />
        {#if audienceConfig}
          <AudiencesField
            config={audienceConfig}
            value={item.content.audiences}
            onChange={(audiences) =>
              handleUpdateBlockContent(item.id, { ...item.content, audiences })}
          />
        {/if}
      </SettingsPopover>
    {/snippet}
    <div class={['flex flex-col', power ? 'gap-4' : 'gap-6']}>
      {#each visibleEntries as [fieldKey, fieldConfig] (fieldKey)}
        <FieldRenderer
          field={fieldConfig as Record<string, any>}
          value={item.content[fieldKey]}
          {fieldKey}
          titleValue={fieldKey === 'slug' ? formData.title : null}
          entityType="collection_{data.slug}"
          onChange={(value) =>
            handleUpdateBlockContent(item.id, { ...item.content, [fieldKey]: value })}
        />
      {/each}
    </div>
  </BlockCard>
{/snippet}

<!-- Power editing: every field of the item in one property sheet, SEO folded away -->
{#snippet sheet()}
  <div class="flex flex-col gap-3">
    <PropertySheet
      fields={[...mainFields, ...sidebarFields]}
      values={formData}
      onChange={setField}
      entityType="collection_{data.slug}"
      titleValue={formData.title}
    >
      {#if canBeHome}<HomeSwitch collectionSlug={data.slug} itemId={data.page.id} row />{/if}
    </PropertySheet>
    {#if data.collectionType?.options?.seo}
      <button
        type="button"
        class="text-muted-foreground hover:text-foreground text-hint flex items-center gap-2 self-start"
        aria-expanded={showSeo}
        onclick={() => (showSeo = !showSeo)}
      >
        <ChevronRight class={['size-4 transition-transform', showSeo && 'rotate-90']} />
        {showSeo ? m.editor_seo_hide() : m.editor_seo_show()}
      </button>
      {#if showSeo}
        <SEOFields
          {formData}
          entityType="collection_{data.slug}"
          titleValue={formData.title}
          onChange={setField}
        />
      {/if}
    {/if}
    <div class="border-t pt-3"><ItemHistory item={data.page} inline /></div>
  </div>
{/snippet}

{#snippet detailsCard()}
  <BlockCard
    id="block-{DETAILS_ID}"
    index={1}
    title={m.editor_details_title()}
    summary={stops[0]?.summary}
    open={isOpen(DETAILS_ID)}
    active={!focus.active && activeBlock === DETAILS_ID}
    onToggle={() => toggleBlockCollapse(DETAILS_ID)}
    dense={power}
  >
    {#if power}
      {@render sheet()}
    {:else}
      <div class="flex flex-col gap-6">{@render fieldList(mainFields, 'main')}</div>
    {/if}
  </BlockCard>
{/snippet}

{#snippet stopCard(stop: RouteStop)}
  {#if stop.id === DETAILS_ID}
    {@render detailsCard()}
  {:else if blockById.get(stop.id)}
    {@render blockCard(blockById.get(stop.id)!)}
  {/if}
{/snippet}

<!-- The switch between route and items, when there's a route, and the panel's close. As a
     sheet over the page (`sheet`), it closes once a block is picked or one is added -->
{#snippet sideContent(onClose: () => void, sheet = false)}
  <div class="flex flex-col gap-4">
    <div class="flex items-center gap-2">
      {#if routeUseful}
        <div class="min-w-0 flex-1">
          <SegmentedControl
            options={[
              { value: 'route', label: m.editor_route_title() },
              { value: 'items', label: itemsName }
            ]}
            value={sideView}
            onChange={setSideView}
            label={m.editor_side_panel()}
          />
        </div>
      {:else}
        <h2 class="min-w-0 flex-1 truncate font-bold">{itemsName}</h2>
      {/if}
      <IconAction icon={X} label={m.common_close()} onclick={onClose} />
    </div>
    {#if sideView === 'items'}
      <ItemsPanel collectionSlug={data.slug} name={itemsName} currentId={data.page?.id} />
    {:else}
      {#if audienceConfig}
        <!-- '*' stands for everyone: side values are slugs, so it can't clash -->
        <label class="flex items-center gap-2">
          <span class="text-muted-foreground shrink-0 text-xs">{m.audiences_viewing_as()}</span>
          <Select.Root
            type="single"
            value={viewingAs ?? '*'}
            onValueChange={(side: string) => (viewingAs = side === '*' ? null : side)}
          >
            <Select.Trigger size="sm" class="min-w-0 flex-1 font-semibold">
              <span class="truncate">
                {audienceConfig.options.find((o) => o.value === viewingAs)?.label ??
                  m.audiences_everyone()}
              </span>
            </Select.Trigger>
            <Select.Content>
              <Select.Item value="*">{m.audiences_everyone()}</Select.Item>
              {#each audienceConfig.options as option (option.value)}
                <Select.Item value={option.value}>{option.label}</Select.Item>
              {/each}
            </Select.Content>
          </Select.Root>
        </label>
      {/if}
      <PageRoute
        {stops}
        {unseen}
        {focus}
        active={activeBlock}
        onOpen={(id) => {
          openBlock(id);
          if (sheet) onClose();
        }}
        {emptyGroups}
        onInsert={(index, outside) => {
          openPicker(index - offset, outside);
          if (sheet) onClose();
        }}
        onInsertInto={(group) => {
          openPickerInto(group);
          if (sheet) onClose();
        }}
        onMove={placeBlock}
      />
    {/if}
  </div>
{/snippet}

{#snippet sidePanel()}
  {@render sideContent(toggleSide)}
{/snippet}

{#snippet settingsPanel()}
  <div class="flex flex-col gap-4">{@render fieldList(sidebarFields, 'sidebar')}</div>
  {#if canBeHome}<HomeSwitch collectionSlug={data.slug} itemId={data.page.id} />{/if}
  <Separator />
  <ItemHistory item={data.page} />
{/snippet}

<OverlayLoader>
  <Header
    back={{ label: data.collectionType.name.plural, href: `/sailor/collections/${data.slug}` }}
    title={plainTitle(data.page?.title) ||
      `${data.isNewItem ? m.common_create() : ''} ${data.collectionType.name.singular}`.trim()}
    contained={false}
    {submitting}
  >
    {#snippet actions()}
      <HeaderActionButton
        icon={PanelLeft}
        title={sideOpen ? m.editor_side_hide() : m.editor_side_show()}
        pressed={sideOpen || sideSheet}
        onclick={toggleSide}
      />
      <!-- In the header, not over the page, so it never pushes the blocks down -->
      {#if data.hasBlocks && stops.length}
        <HeaderActionButton
          icon={allOpen ? ChevronsDownUp : ChevronsUpDown}
          title={allOpen ? m.editor_blocks_close_all() : m.editor_blocks_open_all()}
          onclick={() => setAllOpen(!allOpen)}
        />
      {/if}
    {/snippet}
    {#snippet eyebrow()}
      <EditorEyebrow
        status={formData.status}
        locales={data.localized ? data.availableLocales : []}
        current={data.currentLocale}
        translated={data.translatedLocales}
      />
    {/snippet}
    {#snippet primary()}
      <SaveActions
        onSave={handleSave}
        {submitting}
        hints={power}
        status={publishing ? formData.status : null}
        {statuses}
        isNew={data.isNewItem}
        {unsaved}
        onDiscard={resetFromPage}
      />
    {/snippet}
  </Header>
  <EditorLayout
    aside={sideOpen ? sidePanel : undefined}
    settings={power ? undefined : settingsPanel}
  >
    <PrefillNotice from={data.page?._localePrefilledFrom} locale={data.currentLocale} />
    {#if isInRecovery}
      <Callout icon={AlertTriangle}>
        {m.editor_recovery_banner()}
        {#snippet action()}
          <Button variant="outline" size="sm" onclick={handleRestoreFromBanner}>
            <RotateCcw />{m.editor_recovery_restore()}
          </Button>
        {/snippet}
      </Callout>
    {/if}
    {#if revisionsEnabled && revisionsDialogOpen}
      <RevisionsDialog
        revisions={(data.revisions ?? []) as any}
        activeLocale={data.currentLocale ?? null}
        fields={data.collectionType.fields}
        blocks={Object.fromEntries(data.availableBlocks.map((b: any) => [b.slug, b]))}
        onClose={() => (revisionsDialogOpen = false)}
        onRestore={handleRestoreRevision}
      />
    {/if}

    {#if focus.active}
      {#each focusRows as row ('stop' in row ? row.stop.id : `hidden-${row.hidden[0].id}`)}
        {#if 'stop' in row}
          {@render stopCard(row.stop)}
        {:else}
          <button
            type="button"
            onclick={() => focus.add(...row.hidden.map((stop) => stop.id))}
            class="text-muted-foreground hover:text-foreground text-hint flex items-center gap-3 py-1"
          >
            <span class="border-border flex-1 border-t border-dashed"></span>
            {row.hidden.length === 1
              ? m.editor_focus_hidden_one({ name: row.hidden[0].name })
              : m.editor_focus_hidden_many({ count: row.hidden.length })}
            <span class="border-border flex-1 border-t border-dashed"></span>
          </button>
        {/if}
      {/each}
    {:else if data.hasBlocks}
      {#if hasDetails}
        {@render detailsCard()}
      {/if}
      {#if blocks.length > 0 || groups.length > 0}
        <NestedList
          data={dragDropData}
          hidden={unseenNodes}
          onDataChange={handleDragDropDataChange}
          nestable={true}
          {canAcceptChild}
          indentNested={false}
          listClass="relative grid grid-cols-1 gap-6"
          nestedGroups={blockGroupsEnabled}
          {isGroupNode}
          {groupOuterClass}
          groupInnerClass="grid grid-cols-1 gap-6 border-l-2 border-muted-foreground/40 pl-4 empty:hidden"
        >
          {#snippet children({
            node,
            dragHandleAttributes,
            isDragging = false
          }: {
            node: any;
            dragHandleAttributes: Record<string, any>;
            isDragging?: boolean;
          })}
            {@const item = dragDropData.find((item: FlatItem) => item.id === node.id)}
            {#if (item as any)?.kind === 'group'}
              <BlockGroupContainer
                group={item as any}
                dragAttributes={withoutTouch(dragHandleAttributes)}
                touchHandle={dragHandleAttributes}
                {isDragging}
                childCount={blocks.filter((b: any) => b.group_id === item?.id).length}
                onConfigChange={(patch) => handleGroupConfigChange(item?.id || '', patch)}
                onRemove={() => handleRemoveGroup(item?.id || '')}
                onAdd={() => openPickerInto(item?.id || '')}
              />
            {:else if item}
              {@render blockCard(item, dragHandleAttributes, isDragging)}
            {/if}
          {/snippet}
        </NestedList>
        <AddTile icon={Plus} label={m.editor_blocks_add_button()} onclick={() => openPicker()} />
      {:else}
        <EmptyState
          icon={Puzzle}
          title={m.editor_blocks_empty_title()}
          text={m.editor_blocks_empty_text()}
        >
          <Button type="button" onclick={() => openPicker()}>
            <Plus />{m.editor_blocks_add_button()}
          </Button>
        </EmptyState>
      {/if}
    {:else if power && (mainFields.length > 0 || sidebarFields.length > 0)}
      <Card element="section" class="p-4">{@render sheet()}</Card>
    {:else if mainFields.length > 0}
      <div class="flex flex-col gap-6">{@render fieldList(mainFields, 'main')}</div>
    {:else}
      <EmptyState
        icon={Puzzle}
        title={m.editor_main_empty_title()}
        text={m.editor_main_empty_text()}
      />
    {/if}

    {#if data.collectionType?.options?.seo && !focus.active && !power}
      <!-- The same card as the blocks, unnumbered: it's not a stop on the page -->
      <BlockCard
        id="seo"
        title={m.seo_heading()}
        summary={formData.meta_title || formData.title}
        open={showSeo}
        onToggle={() => (showSeo = !showSeo)}
      >
        {#snippet actions()}
          <IconAction
            icon={RefreshCw}
            label={m.seo_refresh()}
            onclick={() => refreshSeoFromContent(formData, formData.title, setField)}
          />
        {/snippet}
        <SEOFields
          {formData}
          entityType="collection_{data.slug}"
          titleValue={formData.title}
          onChange={setField}
          refresh={false}
        />
      </BlockCard>
    {/if}
  </EditorLayout>
</OverlayLoader>

<BlockPicker
  bind:open={pickerOpen}
  blocks={pickerBlocks}
  where={pickerWhere}
  onPick={handleAddBlock}
/>

<DeleteDialog
  bind:open={removeOpen}
  itemCount={removing.length}
  labels={{ singular: m.common_block_singular(), plural: m.common_block_plural() }}
  description={m.editor_blocks_remove_note()}
  body={removing.length === 1
    ? m.editor_blocks_remove_one({ name: stops.find((s) => s.id === removing[0])?.name ?? '' })
    : m.editor_blocks_remove_many({ count: removing.length })}
  onConfirm={confirmRemove}
  onCancel={() => (removing = [])}
/>

<SaveConflictDialog
  bind:open={conflictOpen}
  {conflict}
  isLoading={submitting}
  onOverwrite={overwriteConflict}
  onDiscard={discardForConflict}
  onShowChanges={revisionsEnabled ? showConflictChanges : undefined}
/>

<Sheet.Root bind:open={sideSheet}>
  <Sheet.Content side="left" showCloseButton={false} class="w-80 overflow-y-auto p-4">
    <Sheet.Title class="sr-only">{m.editor_side_panel()}</Sheet.Title>
    {@render sideContent(() => (sideSheet = false), true)}
  </Sheet.Content>
</Sheet.Root>
