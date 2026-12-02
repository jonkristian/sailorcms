<script lang="ts">
  import type { Component } from 'svelte';
  import { refreshAll } from '$app/navigation';
  import * as Select from 'sailorcms/components/ui/select/index.js';
  import { Badge } from 'sailorcms/components/ui/badge/index.js';
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import SettingsCard from 'sailorcms/components/sailor/settings/SettingsCard.svelte';
  import SettingRow from 'sailorcms/components/sailor/settings/SettingRow.svelte';
  import WakeLoader from 'sailorcms/components/sailor/harbour/WakeLoader.svelte';
  import { toast } from 'sailorcms/core/ui/toast';
  import { m } from '$sailor/i18n';

  let { data } = $props();

  let target = $state('');
  const targetLabel = $derived(
    target === 'media-library'
      ? m.import_media_library()
      : (data.collections.find((c) => c.slug === target)?.name ?? m.import_target_placeholder())
  );

  // Loaded on first pick so the import tools stay out of the settings bundle
  let WordPressImport = $state<Component<{
    collectionSlug: string;
    onImportComplete?: () => void;
  }> | null>(null);
  let loadingTools = $state(false);

  async function loadTools() {
    if (WordPressImport || loadingTools) return;
    loadingTools = true;
    try {
      WordPressImport = (await import('sailorcms/components/sailor/WordPressImport.svelte'))
        .default;
    } catch (error) {
      console.error('Failed to load WordPressImport component:', error);
      toast.error(m.toast_import_load_failed());
    } finally {
      loadingTools = false;
    }
  }

  function pickTarget(value: string) {
    target = value;
    if (value) loadTools();
  }
</script>

<svelte:head>
  <title>{m.import_page_title()} - Sailor CMS</title>
</svelte:head>

<Header title={m.settings_nav_import_label()} description={m.import_page_description()} />

<div class="flex flex-col gap-8">
  <SettingsCard title={m.import_tab_wordpress()}>
    <SettingRow id="import-target" label={m.import_target_label()}>
      <Select.Root type="single" value={target} onValueChange={pickTarget}>
        <Select.Trigger id="import-target" class="w-full">{targetLabel}</Select.Trigger>
        <Select.Content>
          {#each data.collections as collection (collection.slug)}
            <Select.Item value={collection.slug}>
              <div class="flex flex-col">
                <span class="font-medium">{collection.name}</span>
                <span class="text-muted-foreground text-xs">
                  {collection.description || collection.slug}
                </span>
              </div>
            </Select.Item>
          {/each}
          <Select.Item value="media-library">
            <div class="flex flex-col">
              <span class="font-medium">{m.import_media_library()}</span>
              <span class="text-muted-foreground text-xs">
                {m.import_media_library_description()}
              </span>
            </div>
          </Select.Item>
        </Select.Content>
      </Select.Root>
    </SettingRow>
  </SettingsCard>

  {#if !target}
    <p class="text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm">
      {m.import_ready_text()}
    </p>
  {:else if WordPressImport}
    <WordPressImport collectionSlug={target} onImportComplete={() => refreshAll()} />
  {:else}
    <p
      class="text-muted-foreground flex items-center justify-center gap-2 rounded-xl border border-dashed p-6 text-sm"
    >
      <WakeLoader label={m.import_loading_tools()} />
      {loadingTools ? m.import_loading_tools() : m.import_preparing_tools()}
    </p>
  {/if}

  <SettingsCard title={m.import_tab_export()}>
    <SettingRow label={m.export_card_title()} hint={m.export_card_description()}>
      <Badge variant="secondary" class="self-start">{m.export_coming_soon()}</Badge>
    </SettingRow>
  </SettingsCard>
</div>
