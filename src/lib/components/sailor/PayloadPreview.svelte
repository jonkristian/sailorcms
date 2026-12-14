<script lang="ts">
  import HeaderActionButton from './HeaderActionButton.svelte';
  import { inHeaderMenu } from './header-buttons';
  import './PayloadPreview.css';
  import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTrigger
  } from 'sailorcms/components/ui/sheet/index.js';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import Code from '@lucide/svelte/icons/code';
  import Copy from '@lucide/svelte/icons/copy';
  import { toast } from 'sailorcms/core/ui/toast';
  import { m } from '$sailor/i18n';
  import { page } from '$app/state';
  import { htmlToTiptapJson } from 'sailorcms/core/content/content';
  import { formatJson } from 'sailorcms/core/ui/syntax-highlighting';
  import CategoryTree from './CategoryTree.svelte';

  let {
    type = 'collection',
    id,
    slug,
    title = m.payload_preview_default_title(),
    expandedCategory,
    open = $bindable(false),
    initialPayload = $bindable<unknown | null>(null),
    fields = $bindable<Record<string, any>>({})
  }: {
    type?: 'collection' | 'global' | 'settings';
    id: string;
    slug?: string;
    title?: string;
    expandedCategory?: string;
    open?: boolean;
    initialPayload?: unknown | null;
    fields?: Record<string, any>;
  } = $props();

  let highlightedPayload: string = $state('');
  let rawPayload: string = $state('');
  let parsedData: any = $state(null);
  let error: string | null = $state(null);
  let loading = $state(false);

  /**
   * Recursively convert HTML content in wysiwyg fields to JSON
   * Only process fields that are actually wysiwyg type
   */
  function convertWysiwygFieldsToJson(data: any, parentKey?: string, parentContext?: string): any {
    if (typeof data === 'string') {
      // Only convert to TipTap JSON if this field is wysiwyg type
      if (isWysiwygField(parentKey, parentContext) && data.includes('<') && data.includes('>')) {
        return htmlToTiptapJson(data);
      }
      return data;
    }

    if (Array.isArray(data)) {
      return data.map((item, index) =>
        convertWysiwygFieldsToJson(item, `${parentKey}[${index}]`, parentContext)
      );
    }

    if (typeof data === 'object' && data !== null) {
      const result: any = {};
      for (const [key, value] of Object.entries(data)) {
        // Determine context for nested processing
        let currentContext = parentContext;
        if (key === 'blocks') {
          currentContext = 'blocks';
        } else if (parentContext === 'blocks' && key === 'content') {
          currentContext = 'block-content';
        }

        // Only process wysiwyg fields, preserve everything else
        if (isWysiwygField(key, currentContext)) {
          result[key] = convertWysiwygFieldsToJson(value, key, currentContext);
        } else {
          result[key] = value;
        }
      }
      return result;
    }

    return data;
  }

  /**
   * Get field type for a given field key
   */
  function getFieldType(fieldKey?: string): string | null {
    if (!fieldKey || !fields[fieldKey]) {
      return null;
    }
    return fields[fieldKey].type || null;
  }

  /**
   * Check if a field is wysiwyg type, including nested block fields
   */
  function isWysiwygField(fieldKey?: string, parentContext?: string): boolean {
    if (!fieldKey) return false;

    // Check main collection fields
    const fieldType = getFieldType(fieldKey);
    if (fieldType === 'wysiwyg') return true;

    // Check if this is a block content field (blocks often have wysiwyg content)
    if (parentContext === 'blocks' && fieldKey === 'content') {
      return true; // Assume block content is wysiwyg if it contains HTML
    }

    return false;
  }

  async function highlightPayload(data: unknown) {
    try {
      // Convert HTML content to JSON for better preview
      const convertedData = convertWysiwygFieldsToJson(data);
      const jsonString = JSON.stringify(convertedData, null, 2);
      rawPayload = jsonString;

      // For settings, pass data directly to CategoryTree; for others, use direct highlight.js
      if (type === 'settings') {
        parsedData = convertedData; // Use already converted data, no need to parse JSON
        highlightedPayload = ''; // CategoryTree will handle highlighting
      } else {
        highlightedPayload = await formatJson(jsonString);
        parsedData = null; // Not needed for non-settings
      }

      error = null;
    } catch (e) {
      console.error('Error highlighting payload:', e);
      error = e instanceof Error ? e.message : 'Unknown error occurred';
      // Let highlight.js handle the fallback
      highlightedPayload = '';
      parsedData = null;
    }
  }

  async function fetchPayload() {
    loading = true;
    error = null;
    try {
      if (initialPayload) {
        await highlightPayload(initialPayload);
        return;
      }

      const { getCollectionItem } = await import('sailorcms/remote/collections.remote.js');
      const result = await getCollectionItem({
        collection: slug || '',
        id,
        locale: page.url.searchParams.get('locale') ?? undefined
      });

      if (!result.success) {
        throw new Error(`Failed to fetch payload: ${result.error}`);
      }

      await highlightPayload(result.item);
    } catch (e) {
      console.error('Error fetching payload:', e);
      error = e instanceof Error ? e.message : 'Unknown error occurred';
    } finally {
      loading = false;
    }
  }

  function copyPayload() {
    if (!rawPayload) return;
    navigator.clipboard.writeText(rawPayload);
    toast.success(m.toast_payload_copied());
  }

  function handleOpenChange(next: boolean) {
    open = next;
    if (next) fetchPayload();
  }

  const inMenu = inHeaderMenu();
</script>

<!-- Not in the header's phone menu: the menu unmounts when it closes, and the sheet with
     it; a developer's view the phone can do without -->
{#if !inMenu}
  <Sheet {open} onOpenChange={handleOpenChange}>
    <SheetTrigger>
      {#snippet child({ props })}
        <HeaderActionButton {...props} icon={Code} title={m.payload_preview_show()} />
      {/snippet}
    </SheetTrigger>
    <SheetContent class="!w-[50vw] !max-w-[50vw]">
      <SheetHeader class="flex flex-row items-center justify-between space-y-0 pb-4">
        <div class="flex items-center gap-2">
          <Code class="h-4 w-4" />
          <span class="text-sm font-medium">{title}</span>
        </div>
        <Button type="button" variant="outline" onclick={copyPayload}>
          <Copy />
          {m.payload_preview_copy()}
        </Button>
      </SheetHeader>
      <div class="overflow-x-auto rounded">
        {#if error}
          <div class="text-destructive">{m.payload_preview_error({ error })}</div>
        {:else if loading}
          <div class="text-muted-foreground">{m.payload_preview_loading()}</div>
        {:else if type === 'settings' && parsedData}
          <div class="p-4">
            <CategoryTree data={parsedData || {}} {expandedCategory} />
          </div>
        {:else if highlightedPayload}
          <div class="p-4">
            {@html highlightedPayload}
          </div>
        {:else}
          <div class="text-muted-foreground text-hint">{m.payload_preview_none()}</div>
        {/if}
      </div>
    </SheetContent>
  </Sheet>
{/if}
