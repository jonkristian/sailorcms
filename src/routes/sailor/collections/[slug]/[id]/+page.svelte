<script lang="ts">
  import EmptyState from 'sailorcms/components/sailor/EmptyState.svelte';
  import PrefillNotice from 'sailorcms/components/sailor/PrefillNotice.svelte';
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import SaveActions from 'sailorcms/components/sailor/SaveActions.svelte';
  import EditorEyebrow from 'sailorcms/components/sailor/editor/EditorEyebrow.svelte';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { Plus, Puzzle } from '@lucide/svelte';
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
  import PageRoute from 'sailorcms/components/sailor/editor/PageRoute.svelte';
  import { BlockFocus } from 'sailorcms/components/sailor/editor/block-focus.svelte';
  import {
    DETAILS_ID,
    copyBlockContent,
    blockIcon,
    type BlockOption,
    type RouteStop
  } from 'sailorcms/components/sailor/editor/blocks';
  import { generateUUID } from 'sailorcms/core/utils/common';
  import {
    toDndItems,
    fromDndItems,
    buildGroupsFromPage,
    makeGroup,
    groupsToPayload,
    type EditorGroup
  } from 'sailorcms/core/content/block-groups';
  import { blockGroupsEnabled } from '$sailor/generated/block-groups';
  import NestedList from 'sailorcms/components/sailor/dnd/NestedList.svelte';
  import BlockGroupContainer from 'sailorcms/components/sailor/BlockGroupContainer.svelte';
  import SEOFields, { refreshSeoFromContent } from 'sailorcms/components/sailor/SEOFields.svelte';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import RevisionsDialog from 'sailorcms/components/sailor/RevisionsDialog.svelte';
  import OverlayLoader from 'sailorcms/components/sailor/OverlayLoader.svelte';
  import { headerRevisions } from 'sailorcms/core/ui/header-revisions.svelte';
  import type { FlatItem } from 'sailorcms/components/sailor/dnd/types.ts';
  import { saveCollection } from './data.remote';
  import { restoreCollectionItem } from '../../data.remote.js';
  import { goto, refreshAll } from '$app/navigation';
  import { AlertTriangle, RotateCcw } from '@lucide/svelte';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';
  import { getDisplayTitle, fieldLabel } from 'sailorcms/core/content/display';
  import { SvelteMap } from 'svelte/reactivity';
  import { useUnsavedChanges } from 'sailorcms/core/hooks/unsaved-changes.svelte';
  import { tick, untrack } from 'svelte';
  import Kbd from 'sailorcms/components/sailor/Kbd.svelte';
  import PanelLeft from '@lucide/svelte/icons/panel-left';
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
  import ShortcutsDialog from 'sailorcms/components/sailor/editor/ShortcutsDialog.svelte';

  const { data } = $props();

  const unsavedChanges = useUnsavedChanges(
    () => Object.keys(userChanges).length > 0 || blocksChanged
  );

  function buildFormData(page: any): Record<string, any> {
    return {
      ...(page || {}),
      title: page?.title || '',
      slug: page?.slug || '',
      status: page?.status || 'draft',
      meta_title: page?.meta_title || '',
      meta_description: page?.meta_description || ''
    };
  }

  // Reshape the load function's `data.page.blocks` (server-side shape with
  // `data` / `relations` / `fileRelations` split out) into the UI shape the
  // form components consume (`{ id, blockType, content, sort, blockSchema }`).
  // Used at component init *and* after a revision restore, when we re-init
  // the local state from a freshly-invalidated load.
  function buildBlocksFromPage(page: any): any[] {
    return (page?.blocks || []).map((block: any) => {
      const blockData = block.data;
      const blockSchema = block.blockSchema;
      const content: Record<string, any> = {};

      Object.keys(blockData).forEach((key) => {
        if (
          !['id', 'collection_id', 'group_id', 'created_at', 'updated_at', 'sort'].includes(key)
        ) {
          content[key] = blockData[key];
        }
      });

      if (block.relations && block.relations.length > 0) {
        const arrayField = Object.entries(blockSchema.fields).find(
          ([_, field]) => (field as any).type === 'array'
        );
        if (arrayField) {
          const [fieldName, fieldDef] = arrayField;
          const typedFieldDef = fieldDef as any;
          content[fieldName] = block.relations.map((item: any) => {
            const processedItem = { ...item };
            if (typedFieldDef.items?.properties) {
              Object.entries(typedFieldDef.items.properties).forEach(
                ([itemFieldName, itemFieldDef]) => {
                  const t = itemFieldDef as any;
                  if (t.type === 'file' && processedItem[itemFieldName]) {
                    if (
                      typeof processedItem[itemFieldName] === 'object' &&
                      processedItem[itemFieldName].id
                    ) {
                      processedItem[itemFieldName] = processedItem[itemFieldName].id;
                    }
                  }
                }
              );
            }
            return processedItem;
          });
        }
      }

      if (block.fileRelations) {
        Object.entries(block.fileRelations).forEach(([fieldName, fileIds]) => {
          content[fieldName] = fileIds as string[];
        });
      }

      return {
        id: block.id,
        blockType: block.blockType,
        content,
        group_id: blockData.group_id ?? null,
        sort: blockData.sort,
        blockSchema
      };
    });
  }

  let formData: Record<string, any> = $state(untrack(() => buildFormData(data.page)));

  let submitting = $state(false);

  // Revisions: shown when the collection template opts in via options.revisions.
  // New (unsaved) items have no history yet, so the button is hidden until the
  // first save assigns an ID.
  const revisionsEnabled = $derived(
    !data.isNewItem && Boolean((data.collectionType as any)?.options?.revisions)
  );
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

  // Restore re-runs the existing save command with the snapshot's payload as
  // formData (same code path as a normal save: search-index, new revision row,
  // pruning all happen automatically). Restore is one of the few ops that
  // *wants* to overwrite local edit state with the server's truth, so after
  // `refreshAll()` we explicitly re-init `formData` / `blocks` from the
  // refreshed `data.page` — bypassing the `untrack(...)` guard that normally
  // keeps in-progress edits safe from background data refreshes.
  async function handleRestoreRevision(snapshot: Record<string, unknown>): Promise<boolean | void> {
    if (submitting) return false;
    submitting = true;
    try {
      const result = await saveCollection({
        collectionSlug: data.slug,
        itemId: data.page.id,
        data: snapshot as Record<string, any>,
        locale: data.currentLocale ?? undefined
      });
      if (!result.success) {
        toast.error(result.error || m.revisions_restore_failed());
        return false;
      }
      await refreshAll();
      formData = buildFormData(data.page);
      blocks = buildBlocksFromPage(data.page);
      groups = buildGroupsFromPage(data.page);
      userChanges = {};
      blocksChanged = false;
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

  // Saves the item; `next` is the status to save with (Publish, Unpublish). The status on
  // screen only changes once the save succeeds.
  async function handleSave(next?: string) {
    if (submitting) return;

    submitting = true;
    try {
      // Prepare form data
      const formPayload: Record<string, any> = {
        ...formData,
        ...(next ? { status: next } : {}),
        blocks: blocks.map((block: any) => ({
          id: block.id,
          blockType: block.blockType,
          group_id: block.group_id ?? null,
          sort: block.sort,
          content: block.content
        })),
        blockGroups: groupsToPayload(groups)
      };

      // Add SEO fields if SEO is enabled
      if (data.collectionType?.options?.seo) {
        const pageTitle = formData.title || '';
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
        locale: data.currentLocale ?? undefined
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

  // Block picker: where the new block goes, null meaning at the end
  let pickerOpen = $state(false);
  let insertAfter = $state<number | null>(null);
  // Set when adding after a group's last block but outside the group
  let insertOutside = $state(false);
  // Page route: the block last opened from it, and which blocks are in focus
  let activeBlock = $state<string | null>(null);
  const focus = new BlockFocus();
  const blockStates = new SvelteMap<string, boolean>(); // false = collapsed
  // Power editing starts with every block folded to one row and keeps one open at a time;
  // Details always starts open
  const power = $derived(isPower());
  const isOpen = (id: string) => blockStates.get(id) ?? (id === DETAILS_ID || !power);
  let shortcutsOpen = $state(false);

  // The collection's items: a column in place of the route on wide screens, remembered per
  // user, and a sheet on smaller ones
  const itemsOpen = $derived(!!uiPreference('items_panel'));
  let itemsSheet = $state(false);
  const itemsName = $derived(data.collectionType.name.plural);

  function toggleItems() {
    if (matchMedia('(min-width: 80rem)').matches) setUiPreference('items_panel', !itemsOpen);
    else itemsSheet = !itemsSheet;
  }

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

  // The page route beside the editor: worth showing once there are blocks to move
  // between, and hidden on request, remembered per user. Hiding it ends any focus,
  // which only the route can clear.
  const routeUseful = $derived(data.hasBlocks && orderedBlocks.length > 1);
  const routeOpen = $derived(routeUseful && uiPreference('page_route') !== false);

  function toggleRoute() {
    if (routeOpen) focus.clear();
    setUiPreference('page_route', !routeOpen);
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
            summary: new Intl.ListFormat(getUserLocale(), { type: 'conjunction' }).format(
              mainFields.map(([key, field]) => fieldLabel(key, field as Record<string, any>))
            ),
            group: null
          }
        ]
      : []),
    ...orderedBlocks.map((item) => ({
      id: item.id,
      name: templateFor(item.blockType)?.name || item.blockType,
      summary: blockSummary(item),
      group: item.parent_id ?? null
    }))
  ]);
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
    if (insertAfter === null) return orderedBlocks.length ? m.editor_picker_where_end() : undefined;
    if (insertOutside) return m.editor_picker_where_group();
    const stop = stops[insertAfter + offset];
    return m.editor_picker_where({ position: insertAfter + offset + 1, name: stop?.name ?? '' });
  });

  function openPicker(after: number | null = null, outside = false) {
    insertAfter = after;
    insertOutside = outside;
    pickerOpen = true;
  }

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
      formData = buildFormData(data.page);
      blocks = buildBlocksFromPage(data.page);
      groups = buildGroupsFromPage(data.page);
      userChanges = {};
      blocksChanged = false;
    }
  });

  // Handle title changes (no longer auto-generates slug)
  function setField(fieldName: string, value: any) {
    formData[fieldName] = value;
    userChanges[fieldName] = value;
  }

  // A new block lands right after the chosen one, inside the same group, or at the end
  function handleAddBlock(blockType: string) {
    const template = templateFor(blockType);
    if (!template?.fields) {
      console.error('No schema found for block type:', blockType);
      return;
    }

    const after = insertAfter === null ? null : orderedBlocks[insertAfter];
    const block: FlatItem = {
      id: generateUUID(),
      kind: 'block',
      parent_id: insertOutside ? null : (after?.parent_id ?? null),
      name: template.name,
      blockType,
      content: {},
      blockSchema: template.fields,
      sort: 0
    };
    const items = [...dragDropData];
    const at =
      insertAfter === null
        ? items.length
        : after
          ? items.findIndex((item) => item.id === after.id) + 1
          : 0;
    items.splice(at, 0, block);
    handleDragDropDataChange(items);

    insertAfter = null;
    insertOutside = false;
    openBlock(block.id);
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

  // Alt+Up/Down steps between blocks, Alt+Shift+Up/Down moves one. They act on the block
  // you're working in (even mid-sentence), else the one last opened.
  function handleShortcuts(e: KeyboardEvent) {
    if (e.key === '?' && !isTyping(e) && !inDialog(e)) {
      e.preventDefault();
      shortcutsOpen = true;
      return;
    }
    const plain = !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey;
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
</script>

<svelte:window onkeydown={handleShortcuts} />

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

{#snippet blockCard(
  item: FlatItem,
  dragHandleAttributes: Record<string, any> = {},
  isDragging = false
)}
  {@const blockTemplate = templateFor(item.blockType)}
  {@const visibleEntries = Object.entries(blockTemplate?.fields || {}).filter(
    ([, c]) => !(c as Record<string, any>).hidden
  )}
  {@const place = siblingsOf(item.id)}
  <BlockCard
    id="block-{item.id}"
    index={stopPosition.get(item.id)}
    title={blockTemplate?.name || item.blockType}
    summary={blockSummary(item)}
    open={isOpen(item.id)}
    active={!focus.active && activeBlock === item.id}
    onToggle={() => toggleBlockCollapse(item.id)}
    onMove={(dir) => moveBlock(item.id, dir)}
    canMoveUp={!!place && place.at > 0}
    canMoveDown={!!place && place.at < place.siblings.length - 1}
    onDuplicate={() => duplicateBlock(item.id)}
    onGroup={blockGroupsEnabled && !item.parent_id ? () => handleGroupBlock(item.id) : undefined}
    onRemove={() => askRemove(item.id)}
    dragAttributes={dragHandleAttributes}
    {isDragging}
    dense={power}
    icon={blockIcon(blockTemplate)}
  >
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
      {:else}
        <p class="text-muted-foreground text-sm">{m.editor_blocks_no_fields()}</p>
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
    />
    {#if canBeHome}<HomeSwitch collectionSlug={data.slug} itemId={data.page.id} />{/if}
    {#if data.collectionType?.options?.seo}
      <button
        type="button"
        class="text-muted-foreground hover:text-foreground self-start text-[13px]"
        aria-expanded={showSeo}
        onclick={() => (showSeo = !showSeo)}
      >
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

<!-- Beside the route's title: remove the blocks it's focused on -->
{#snippet blockTools()}
  {#if focusedBlocks.length}
    <IconAction
      icon={Trash2}
      label={m.editor_blocks_remove_focused({ count: focusedBlocks.length })}
      onclick={() => askRemove(...focusedBlocks.map((item) => item.id))}
    />
  {/if}
{/snippet}

<OverlayLoader>
  <Header
    compact={power}
    title={data.page?.title ||
      `${data.isNewItem ? m.common_create() : ''} ${data.collectionType.name.singular}`.trim()}
    contained={false}
    {submitting}
  >
    {#snippet actions()}
      <HeaderActionButton
        icon={PanelLeft}
        title={itemsOpen
          ? m.editor_items_hide({ name: itemsName.toLowerCase() })
          : m.editor_items_show({ name: itemsName.toLowerCase() })}
        pressed={itemsOpen || itemsSheet}
        onclick={toggleItems}
      />
      {#if routeUseful && !itemsOpen}
        <HeaderActionButton
          icon={ListTree}
          title={routeOpen ? m.editor_route_hide() : m.editor_route_show()}
          pressed={routeOpen}
          onclick={toggleRoute}
        />
      {/if}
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
        back={{ label: data.collectionType.name.plural, href: `/sailor/collections/${data.slug}` }}
        status={formData.status}
        statuses={publishing ? statuses : []}
        onStatus={(next) => setField('status', next)}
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
        isNew={data.isNewItem}
        {unsaved}
      />
    {/snippet}
  </Header>
  <div class="flex flex-col gap-6 px-6 md:flex-row xl:gap-10">
    {#if itemsOpen || routeOpen}
      <!-- One width for the outline and the items list, so switching doesn't move the page -->
      <aside class="hidden w-64 shrink-0 xl:block">
        <div
          class="sticky top-(--header-height) flex max-h-[calc(100vh-var(--header-height))] flex-col overflow-y-auto px-1 pt-4 pb-6"
        >
          {#if itemsOpen}
            <ItemsPanel
              collectionSlug={data.slug}
              name={itemsName}
              currentId={data.page?.id}
              onClose={() => setUiPreference('items_panel', false)}
            />
          {:else}
            <PageRoute
              {stops}
              {focus}
              active={activeBlock}
              onOpen={openBlock}
              onInsert={(index, outside) => openPicker(index - offset, outside)}
              onMove={placeBlock}
              onClose={toggleRoute}
              tools={blockTools}
            />
          {/if}
        </div>
      </aside>
    {/if}
    <!-- The page itself, in one reading column -->
    <div class="flex min-w-0 flex-1 justify-center">
      <div
        class={['flex w-full min-w-0 flex-col gap-5 pt-4 pb-10', power ? 'max-w-6xl' : 'max-w-3xl']}
      >
        <PrefillNotice from={data.page?._localePrefilledFrom} locale={data.currentLocale} />
        {#if isInRecovery}
          <div
            class="flex items-center justify-between gap-4 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
          >
            <div class="flex items-center gap-2">
              <AlertTriangle class="size-4 shrink-0" />
              <span>{m.editor_recovery_banner()}</span>
            </div>
            <Button variant="outline" size="sm" onclick={handleRestoreFromBanner}>
              <RotateCcw class="mr-1 size-3.5" />
              {m.editor_recovery_restore()}
            </Button>
          </div>
        {/if}
        {#if revisionsEnabled && revisionsDialogOpen}
          <RevisionsDialog
            revisions={(data.revisions ?? []) as any}
            activeLocale={data.currentLocale ?? null}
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
                class="text-muted-foreground hover:text-foreground flex items-center gap-3 py-1 text-[13px]"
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
              onDataChange={handleDragDropDataChange}
              nestable={true}
              {canAcceptChild}
              indentNested={false}
              listClass="relative grid gap-5"
              nestedGroups={blockGroupsEnabled}
              {isGroupNode}
              {groupOuterClass}
              groupInnerClass="grid gap-5 border-l-2 border-muted-foreground/40 pl-4 empty:hidden"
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
                    dragAttributes={dragHandleAttributes}
                    {isDragging}
                    childCount={blocks.filter((b: any) => b.group_id === item?.id).length}
                    onConfigChange={(patch) => handleGroupConfigChange(item?.id || '', patch)}
                    onRemove={() => handleRemoveGroup(item?.id || '')}
                  />
                {:else if item}
                  {@render blockCard(item, dragHandleAttributes, isDragging)}
                {/if}
              {/snippet}
            </NestedList>
            <button
              type="button"
              onclick={() => openPicker()}
              class="border-border text-muted-foreground hover:border-primary hover:text-primary flex items-center justify-center gap-2 rounded-xl border-2 border-dashed py-4 font-semibold"
            >
              <Plus class="size-4" />{m.editor_blocks_add_button()}
            </button>
            {#if power}
              <button
                type="button"
                class="text-muted-foreground hover:text-foreground self-start text-[13px]"
                onclick={() => (shortcutsOpen = true)}
              >
                <Kbd keys="?" />
                {m.editor_key_shortcuts()}
              </button>
            {/if}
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
          <section class="bg-card ring-border rounded-lg p-4 ring-1">{@render sheet()}</section>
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
      </div>
    </div>

    <!-- Settings sidebar: a sticky column on desktop, below the content on mobile -->
    {#if !power}
      <div
        class:hidden={focus.active}
        class="bg-background border-t md:sticky md:top-[var(--header-height)] md:h-[calc(100vh-var(--header-height))] md:w-80 md:border-t-0 md:border-l"
      >
        <div class="flex flex-col gap-6 overflow-y-auto p-4 md:h-full">
          <div class="flex flex-col gap-4">{@render fieldList(sidebarFields, 'sidebar')}</div>
          {#if canBeHome}<HomeSwitch collectionSlug={data.slug} itemId={data.page.id} />{/if}
          <Separator />
          <ItemHistory item={data.page} />
        </div>
      </div>
    {/if}
  </div>
</OverlayLoader>

<BlockPicker
  bind:open={pickerOpen}
  blocks={availableBlocks}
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

<ShortcutsDialog bind:open={shortcutsOpen} />

<Sheet.Root bind:open={itemsSheet}>
  <Sheet.Content side="left" showCloseButton={false} class="w-80 p-4">
    <Sheet.Title class="sr-only">{itemsName}</Sheet.Title>
    <ItemsPanel
      collectionSlug={data.slug}
      name={itemsName}
      currentId={data.page?.id}
      onClose={() => (itemsSheet = false)}
    />
  </Sheet.Content>
</Sheet.Root>
