<script lang="ts">
  import EmptyState from 'sailorcms/components/sailor/EmptyState.svelte';
  import { confirm } from 'sailorcms/core/ui/confirm.svelte';
  import SettingsSection from 'sailorcms/components/sailor/settings/SettingsSection.svelte';
  import { refreshAll } from '$app/navigation';
  import Cloud from '@lucide/svelte/icons/cloud';
  import HardDrive from '@lucide/svelte/icons/hard-drive';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { Badge } from 'sailorcms/components/ui/badge/index.js';
  import DataTable from 'sailorcms/components/sailor/table/DataTable.svelte';
  import SettingsCard from 'sailorcms/components/sailor/settings/SettingsCard.svelte';
  import SettingsPage from 'sailorcms/components/sailor/settings/SettingsPage.svelte';
  import SettingRow from 'sailorcms/components/sailor/settings/SettingRow.svelte';
  import WakeLoader from 'sailorcms/components/sailor/harbour/WakeLoader.svelte';
  import { toast } from 'sailorcms/core/ui/toast';
  import { pluralize } from 'sailorcms/utils/ui/text';
  import { formatFileSize } from 'sailorcms/utils/files/client';
  import { repairFileUrls, checkFiles, importFiles } from 'sailorcms/remote/files.remote.js';
  import { purgeImageCache, enforceImageCacheSize } from 'sailorcms/remote/storage.remote.js';
  import { m } from '$sailor/i18n';
  import type { PageData } from './$types';

  const { data }: { data: PageData } = $props();

  const config = $derived(data.displayConfig);

  // S3-compatible services, known by their endpoint's host
  const S3_SERVICES: [RegExp, string][] = [
    [/\.r2\.cloudflarestorage\.com$/, 'Cloudflare R2'],
    [/\.digitaloceanspaces\.com$/, 'DigitalOcean Spaces'],
    [/\.backblazeb2\.com$/, 'Backblaze B2'],
    [/\.wasabisys\.com$/, 'Wasabi'],
    [/(^|\.)amazonaws\.com$/, 'Amazon S3']
  ];

  /** The service behind an S3 endpoint: Amazon S3 without one, else by its host. */
  function s3Service(endpoint: string | undefined): string {
    if (!endpoint) return 'Amazon S3';
    let host = '';
    try {
      host = new URL(endpoint).hostname;
    } catch {
      return m.settings_storage_provider_s3_compatible();
    }
    return (
      S3_SERVICES.find(([pattern]) => pattern.test(host))?.[1] ??
      m.settings_storage_provider_s3_compatible()
    );
  }
  const stats = $derived(data.imageCacheStats);

  // DataTable keys rows by id
  const folders = $derived(data.folders.map((folder) => ({ ...folder, id: folder.name })));
  const folderColumns = [
    { key: 'name', label: m.settings_db_col_name() },
    { key: 'size', label: m.media_col_size(), width: 200 }
  ];
  const totalFiles = $derived(data.folders.reduce((sum, folder) => sum + folder.count, 0));
  const totalSize = $derived(data.folders.reduce((sum, folder) => sum + folder.size, 0));
  const anyTruncated = $derived(data.folders.some((folder) => folder.truncated));
  // Folders, files and their size, with a plus where a folder was too big to count
  const overviewMeta = $derived.by(() => {
    if (!data.folders.length) return undefined;
    const more = anyTruncated ? '+' : '';
    return [
      `${data.folders.length} ${pluralize(data.folders.length, m.common_folder_singular(), m.common_folder_plural())}`,
      `${totalFiles}${more} ${pluralize(totalFiles, m.common_file_singular(), m.common_file_plural())}`,
      `${formatFileSize(totalSize)}${more}`
    ].join(', ');
  });

  let importScanResult: any = $state(null);
  let repairScanResult: any = $state(null);
  let scanning = $state(false);
  let importing = $state(false);
  let repairing = $state<'check' | 'fix' | null>(null);
  let purging = $state(false);
  let enforcing = $state(false);

  async function check() {
    scanning = true;
    try {
      const result = await checkFiles({});
      if (result.success) {
        importScanResult = result;
        toast.success(result.message);
      } else {
        toast.error(result.error || m.toast_check_failed());
      }
    } catch {
      toast.error(m.toast_check_failed());
    } finally {
      scanning = false;
    }
  }

  async function doImport() {
    importing = true;
    try {
      const result = await importFiles({ dryRun: false });
      if (result.success) {
        toast.success(result.message ?? '');
        importScanResult = null;
        await refreshAll();
      } else {
        toast.error(result.error || m.toast_import_failed());
      }
    } catch {
      toast.error(m.toast_import_failed());
    } finally {
      importing = false;
    }
  }

  async function repair(dryRun = false) {
    repairing = dryRun ? 'check' : 'fix';
    try {
      const result = await repairFileUrls({ dryRun, provider: 'auto' });
      if (result.success) {
        const count = (result as any).repaired || 0;
        if (dryRun) {
          repairScanResult = result;
          toast.success(m.toast_repair_analysis({ count }));
        } else {
          toast.success(m.toast_repair_completed({ count }));
          repairScanResult = null;
        }
      } else {
        toast.error(result.error || m.toast_repair_failed());
      }
    } catch {
      toast.error(m.toast_repair_failed());
    } finally {
      repairing = null;
    }
  }

  async function purgeCache() {
    const ok = await confirm({
      title: m.settings_storage_image_cache_button(),
      body: m.settings_storage_image_cache_confirm(),
      confirmLabel: m.settings_storage_image_cache_button(),
      destructive: true
    });
    if (!ok) return;
    purging = true;
    try {
      const result = await purgeImageCache({});
      if (result.success) {
        toast.success(m.settings_storage_image_cache_purged({ count: result.removed }));
        await refreshAll();
      } else {
        toast.error(result.error || m.settings_storage_image_cache_failed());
      }
    } catch {
      toast.error(m.settings_storage_image_cache_failed());
    } finally {
      purging = false;
    }
  }

  async function enforceCacheSize() {
    enforcing = true;
    try {
      const result = await enforceImageCacheSize({});
      if (!result.success) {
        toast.error(result.error || m.settings_storage_image_cache_enforce_failed());
        return;
      }
      if (result.limit === 0) {
        toast.error(m.settings_storage_image_cache_enforce_no_limit());
      } else if (result.removed === 0) {
        toast.success(
          m.settings_storage_image_cache_enforce_under_limit({
            size: formatFileSize(result.beforeBytes),
            limit: formatFileSize(result.limit)
          })
        );
      } else {
        toast.success(
          m.settings_storage_image_cache_enforce_pruned({
            count: result.removed,
            freed: formatFileSize(result.freedBytes)
          })
        );
      }
      await refreshAll();
    } catch {
      toast.error(m.settings_storage_image_cache_enforce_failed());
    } finally {
      enforcing = false;
    }
  }
</script>

<svelte:head>
  <title>{m.settings_storage_page_title()} - Sailor CMS</title>
</svelte:head>

{#snippet value(text: string | undefined | null)}
  <code class="text-sm break-all">{text || m.settings_storage_not_set()}</code>
{/snippet}

<SettingsPage>
  <SettingsCard title={m.settings_storage_current_config_title()}>
    <SettingRow
      label={m.settings_storage_provider_label()}
      hint={m.settings_storage_current_config_description()}
    >
      <span class="flex items-center gap-2 text-sm font-medium">
        {#if config.provider === 's3'}
          <Cloud class="size-4" />{s3Service(config.s3?.endpoint)}
        {:else}
          <HardDrive class="size-4" />{m.settings_storage_provider_local()}
        {/if}
      </span>
    </SettingRow>
    {#if config.provider === 's3' && config.s3}
      <SettingRow label={m.settings_storage_s3_bucket()}>
        {@render value(config.s3.bucket)}
      </SettingRow>
      {#if config.s3.endpoint}
        <SettingRow label={m.settings_storage_endpoint()}>
          {@render value(config.s3.endpoint)}
        </SettingRow>
      {/if}
      <SettingRow label={m.settings_storage_aws_region()}>
        {@render value(config.s3.region)}
      </SettingRow>
      <SettingRow label={m.settings_storage_public_url()}>
        {@render value(config.s3.publicUrl)}
      </SettingRow>
      <SettingRow label={m.settings_storage_folder_structure()}>
        {@render value(config.upload?.folderStructure || 'flat')}
      </SettingRow>
      <SettingRow label={m.settings_storage_max_file_size()}>
        {@render value(config.upload?.maxFileSize || '10.0MB')}
      </SettingRow>
    {:else}
      <SettingRow label={m.settings_storage_upload_dir()}>
        {@render value(config.local.uploadDir)}
      </SettingRow>
      <SettingRow label={m.settings_storage_public_url()}>
        {@render value(config.local.publicUrl)}
      </SettingRow>
    {/if}
  </SettingsCard>

  <SettingsSection
    title={m.settings_storage_overview_title()}
    meta={overviewMeta}
    description={m.settings_storage_overview_description()}
  >
    {#if folders.length === 0}
      <EmptyState text={m.settings_storage_overview_empty()} />
    {:else}
      <DataTable items={folders} columns={folderColumns}>
        {#snippet cellRenderer(folder: (typeof folders)[number], column: { key: string })}
          {#if column.key === 'name'}
            <span class="flex items-center gap-2">
              <span class="truncate font-mono text-sm">{folder.name}/</span>
              {#if folder.excluded}
                <Badge variant="secondary" class="shrink-0 text-xs">
                  {m.settings_storage_overview_excluded()}
                </Badge>
              {/if}
            </span>
          {:else if column.key === 'size'}
            <span class="text-muted-foreground text-hint whitespace-nowrap">
              {#if folder.count === 0}
                {m.settings_storage_overview_empty_folder()}
              {:else}
                {folder.truncated ? '1000+' : folder.count}
                {pluralize(folder.count, m.common_file_singular(), m.common_file_plural())}
                · {formatFileSize(folder.size)}{folder.truncated ? '+' : ''}
              {/if}
            </span>
          {/if}
        {/snippet}
      </DataTable>
    {/if}
  </SettingsSection>

  {#snippet side()}
    <SettingsCard title={m.settings_storage_maintenance_title()}>
      <SettingRow
        label={m.settings_storage_import_title()}
        hint={m.settings_storage_import_description()}
      >
        <div class="flex flex-wrap gap-2">
          <Button variant="outline" onclick={check} disabled={scanning || importing}>
            {#if scanning}
              <WakeLoader label={m.settings_storage_scanning()} />{m.settings_storage_scanning()}
            {:else}
              {m.settings_storage_scan_button()}
            {/if}
          </Button>
          {#if importScanResult?.stats?.imported > 0}
            <Button onclick={doImport} disabled={importing}>
              {#if importing}<WakeLoader label={m.common_loading()} />{/if}
              {m.settings_storage_import_count_button({ count: importScanResult.stats.imported })}
            </Button>
          {/if}
        </div>
        {#if importScanResult}
          <p class="text-muted-foreground text-hint">
            {importScanResult.stats.imported === 0
              ? m.settings_storage_import_none()
              : m.settings_storage_import_ready({ count: importScanResult.stats.imported })}
          </p>
          {#if importScanResult.files?.length > 0}
            <ul
              class="bg-muted/50 text-muted-foreground flex flex-col gap-1 rounded-md p-3 text-xs"
            >
              {#each importScanResult.files.slice(0, 5) as file (file.path)}
                <li class="truncate font-mono">{file.path}</li>
              {/each}
              {#if importScanResult.files.length > 5}
                <li class="text-muted-foreground/70">
                  {m.settings_storage_import_more_files({
                    count: importScanResult.files.length - 5
                  })}
                </li>
              {/if}
            </ul>
          {/if}
        {/if}
      </SettingRow>

      <SettingRow
        label={m.settings_storage_repair_title()}
        hint={m.settings_storage_repair_description()}
      >
        <div class="flex flex-wrap gap-2">
          <Button variant="outline" onclick={() => repair(true)} disabled={!!repairing}>
            {#if repairing === 'check'}<WakeLoader label={m.common_loading()} />{/if}
            {m.settings_storage_repair_check_button()}
          </Button>
          {#if repairScanResult?.repaired > 0}
            <Button onclick={() => repair(false)} disabled={!!repairing}>
              {#if repairing === 'fix'}<WakeLoader label={m.common_loading()} />{/if}
              {m.settings_storage_repair_fix_button({ count: repairScanResult.repaired })}
            </Button>
          {/if}
        </div>
        {#if repairScanResult}
          <p class="text-muted-foreground text-hint">
            {repairScanResult.repaired === 0
              ? m.settings_storage_repair_none()
              : m.settings_storage_repair_summary({
                  count: repairScanResult.repaired,
                  files: pluralize(
                    repairScanResult.repaired,
                    m.common_file_singular(),
                    m.common_file_plural()
                  )
                })}
          </p>
        {/if}
      </SettingRow>
    </SettingsCard>

    <SettingsCard title={m.settings_storage_image_cache_title()}>
      {#if stats}
        <SettingRow label={m.settings_storage_image_transform_label()}>
          <span class="text-sm font-medium">
            {stats.transformProvider === 'local'
              ? m.settings_storage_image_transform_local()
              : stats.transformProvider}
          </span>
          <!-- Counts are null under an external provider: the local cache is
             neither written nor read, so a figure would describe nothing. -->
          {#if stats.count === null || stats.bytes === null}
            {#if stats.transformProvider !== 'local'}
              <p class="text-muted-foreground text-hint">
                {m.settings_storage_image_transform_external_note({
                  provider: stats.transformProvider
                })}
              </p>
            {:else if !stats.cacheEnabled}
              <p class="text-muted-foreground text-hint">
                {m.settings_storage_image_cache_disabled()}
              </p>
            {/if}
          {/if}
        </SettingRow>
        {#if stats.count !== null && stats.bytes !== null}
          <SettingRow label={m.settings_storage_image_cache_variants_label()}>
            <span class="text-sm tabular-nums">{stats.count}</span>
          </SettingRow>
          <SettingRow label={m.settings_storage_image_cache_size_label()}>
            <span class="text-sm tabular-nums">
              {stats.limit > 0
                ? m.settings_storage_image_cache_size({
                    size: formatFileSize(stats.bytes),
                    limit: formatFileSize(stats.limit)
                  })
                : m.settings_storage_image_cache_size_nolimit({
                    size: formatFileSize(stats.bytes)
                  })}
            </span>
            <Button
              variant="outline"
              class="self-start"
              onclick={enforceCacheSize}
              disabled={enforcing}
            >
              {#if enforcing}
                <WakeLoader label={m.settings_storage_image_cache_enforce_running()} />
                {m.settings_storage_image_cache_enforce_running()}
              {:else}
                {m.settings_storage_image_cache_enforce_button()}
              {/if}
            </Button>
          </SettingRow>
        {/if}
      {/if}
      <SettingRow
        label={m.settings_storage_image_cache_button()}
        hint={m.settings_storage_image_cache_description()}
      >
        <Button variant="destructive" class="self-start" onclick={purgeCache} disabled={purging}>
          {#if purging}
            <WakeLoader label={m.settings_storage_image_cache_purging()} />
            {m.settings_storage_image_cache_purging()}
          {:else}
            <Trash2 />{m.settings_storage_image_cache_button()}
          {/if}
        </Button>
      </SettingRow>
    </SettingsCard>
  {/snippet}
</SettingsPage>
