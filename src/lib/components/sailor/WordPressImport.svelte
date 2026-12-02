<script lang="ts">
  import SettingsSection from 'sailorcms/components/sailor/settings/SettingsSection.svelte';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { Checkbox } from 'sailorcms/components/ui/checkbox/index.js';
  import { Input } from 'sailorcms/components/ui/input/index.js';
  import { Label } from 'sailorcms/components/ui/label/index.js';
  import { Badge } from 'sailorcms/components/ui/badge/index.js';
  import * as Select from 'sailorcms/components/ui/select/index.js';
  import { Progress } from 'sailorcms/components/ui/progress/index.js';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import { toast } from 'sailorcms/core/ui/toast';
  import { m } from '$sailor/i18n';
  import SettingsCard from './settings/SettingsCard.svelte';
  import SettingRow from './settings/SettingRow.svelte';
  import WakeLoader from './harbour/WakeLoader.svelte';
  import { browser } from '$app/env';

  let {
    collectionSlug,
    open = $bindable(false),
    onImportComplete
  }: {
    collectionSlug: string;
    open?: boolean;
    onImportComplete?: () => void;
  } = $props();

  // Check if we're importing to media library
  const isMediaLibraryImport = $derived(collectionSlug === 'media-library');

  // API configuration state
  let apiConfig = $state({
    baseUrl: '',
    username: '',
    password: ''
  });

  // Import flow state
  let currentStep = $state(1); // 1: credentials, 2: preview, 3: selection, 4: mapping, 5: import
  let previewData: any = $state(null);
  let selectedPostType: string = $state('posts'); // Default to posts

  // Derived values for better performance
  const selectedPostTypeData = $derived(
    previewData?.postTypes.find((pt: any) => pt.name === selectedPostType)
  );

  const hasValidPostTypes = $derived(previewData?.postTypes && previewData.postTypes.length > 0);

  const canProceedToMapping = $derived(selectedPostType && hasValidPostTypes);

  const isApiConfigValid = $derived(
    apiConfig.baseUrl.trim() !== '' &&
      apiConfig.username.trim() !== '' &&
      apiConfig.password.trim() !== ''
  );

  // Import options
  let createCategories = $state(true);
  let createTags = $state(true);
  let skipExistingSlugs = $state(false);

  // Author mapping options - simplified
  let tryEmailMatching = $state(true); // true = try email matching, false = always use current user
  const useCurrentUserAsAuthor = $derived(!tryEmailMatching);

  let statusMapping = $state({
    publish: 'published',
    draft: 'draft',
    private: 'private'
  });

  // Import state
  let importing = $state(false);
  let importProgress = $state(0);
  let importStatus = $state('');
  type ImportResult = {
    success: boolean;
    imported: number;
    skipped: number;
    errors: string[];
    files: { imported: number; failed: number };
    total: number;
  };
  let importResult = $state<ImportResult | null>(null);

  // Collection fields
  let availableFields: Array<{ key: string; label: string; type: string }> = $state([]);
  let loadingFields = $state(false);

  // Field mapping state - user selects manually
  let fieldMappings = $state({
    title: '',
    content: '',
    excerpt: '',
    featured_image: '',
    categories: ''
  });

  // Field processing (whether to strip HTML from content fields)
  let stripHtmlOptions = $state({
    content: false, // Default: keep HTML for content
    excerpt: true // Default: strip HTML for excerpt
  });

  // API configuration helpers
  function resetApiConfig() {
    apiConfig = {
      baseUrl: '',
      username: '',
      password: ''
    };
    importResult = null;
  }

  // Preview functionality
  let loadingPreview = $state(false);
  let previewError = $state('');

  async function fetchPreview() {
    if (!isApiConfigValid) {
      toast.error(m.toast_wp_invalid_credentials());
      return;
    }

    loadingPreview = true;
    previewError = '';

    try {
      const { previewWordPressAPI } = await import('sailorcms/remote/wordpress.remote.js');
      const result = await previewWordPressAPI({
        apiConfig: {
          baseUrl: apiConfig.baseUrl.trim(),
          username: apiConfig.username.trim(),
          password: apiConfig.password.trim()
        },
        postsPerPage: 5,
        maxPages: 1
      });

      if (result.success) {
        previewData = result.data;
        currentStep = 2; // Move to preview step
        toast.success(m.toast_preview_loaded());
      } else {
        previewError = result.error || m.wp_error_load_preview();
        toast.error(previewError);
      }
    } catch (error) {
      previewError = m.wp_error_connect();
      toast.error(previewError);
      console.error('Preview error:', error);
    } finally {
      loadingPreview = false;
    }
  }

  function goToStep(step: number) {
    currentStep = step;
    if (step === 3 && browser && collectionSlug && availableFields.length === 0) {
      fetchCollectionFields();
    }
  }

  // Import function
  async function startImport() {
    if (!isApiConfigValid) {
      toast.error(m.toast_wp_invalid_credentials());
      return;
    }

    importing = true;
    importProgress = 0;
    importStatus = m.wp_status_connecting();
    importResult = null;

    try {
      // Start import process with manual progress updates
      importStatus = m.wp_status_connecting();
      importProgress = 10;

      const { importWordPressContent } = await import('sailorcms/remote/wordpress.remote.js');

      // Update progress during fetch phase
      importStatus = m.wp_status_fetching();
      importProgress = 25;

      // Start the import
      const importPromise = importWordPressContent({
        collectionSlug,
        selectedPostType, // Add the selected post type
        downloadFiles: true, // Always download files for complete import
        createCategories,
        createTags,
        skipExistingSlugs,
        useCurrentUserAsAuthor,
        statusMapping: statusMapping as Record<string, 'draft' | 'published' | 'archived'>,
        fieldMappings,
        apiConfig: {
          baseUrl: apiConfig.baseUrl.trim(),
          username: apiConfig.username.trim(),
          password: apiConfig.password.trim()
        }
      });

      // Simulate progress during import
      const progressUpdates = [
        { progress: 40, status: m.wp_status_processing() },
        { progress: 55, status: m.wp_status_categories_tags() },
        { progress: 70, status: m.wp_status_downloading() },
        { progress: 85, status: m.wp_status_finalizing() }
      ];

      let updateIndex = 0;
      const progressInterval = setInterval(() => {
        if (updateIndex < progressUpdates.length) {
          const update = progressUpdates[updateIndex];
          importProgress = update.progress;
          importStatus = update.status;
          updateIndex++;
        }
      }, 2000); // Update every 2 seconds

      const result = await importPromise;
      clearInterval(progressInterval);

      importProgress = 100;
      importStatus = m.wp_status_completed();

      if (result.success) {
        importResult = {
          success: true,
          imported: result.data?.result?.imported || 0,
          skipped: result.data?.result?.skipped || 0,
          errors: result.data?.result?.errors || [],
          files: {
            imported: result.data?.result?.files?.imported || 0,
            failed: result.data?.result?.files?.failed || 0
          },
          total: (result.data?.result?.imported || 0) + (result.data?.result?.skipped || 0)
        };

        toast.success(result.data?.message || m.toast_import_completed());
        if (onImportComplete) {
          onImportComplete();
        }
      } else {
        importStatus = m.toast_import_failed();
        toast.error(result.error || m.toast_import_failed());
      }
    } catch (error) {
      importStatus = m.toast_import_failed();
      toast.error(
        m.toast_import_failed_with_error({
          error: error instanceof Error ? error.message : m.toast_unknown_error()
        })
      );
    } finally {
      importing = false;
    }
  }

  // Fetch collection fields
  async function fetchCollectionFields() {
    if (!collectionSlug) return;

    loadingFields = true;
    try {
      const { getCollectionFields } = await import('sailorcms/remote/collections.remote.js');
      const result = await getCollectionFields({ collection: collectionSlug });

      if (result.success) {
        availableFields = result.fields || [];
      } else {
        console.error('Failed to fetch fields:', result.error);
      }
    } catch (error) {
      console.error('Failed to fetch collection fields:', error);
    } finally {
      loadingFields = false;
    }
  }

  type MappingKey = keyof typeof fieldMappings;
  type StatusKey = keyof typeof statusMapping;

  const statusLabels: Record<string, string> = {
    published: m.wp_status_value_published(),
    draft: m.wp_status_value_draft(),
    archived: m.wp_status_value_archived(),
    private: m.wp_status_value_private()
  };

  function fieldLabel(key: MappingKey) {
    const value = fieldMappings[key];
    return value ? availableFields.find((f) => f.key === value)?.label || value : '';
  }

  // Media imports skip the mapping step
  const steps = $derived([
    m.wp_step_connect(),
    m.wp_step_select(),
    ...(isMediaLibraryImport ? [] : [m.wp_step_map()]),
    m.wp_step_import_short({ step: isMediaLibraryImport ? 3 : 4 })
  ]);
  const resultStats = $derived(
    importResult
      ? [
          { count: importResult.imported, label: m.wp_results_imported(), tone: 'text-success' },
          { count: importResult.skipped, label: m.wp_results_skipped(), tone: 'text-warning' },
          { count: importResult.files.imported, label: m.wp_results_files_imported(), tone: '' },
          {
            count: importResult.files.failed,
            label: m.wp_results_files_failed(),
            tone: importResult.files.failed ? 'text-destructive' : ''
          }
        ]
      : []
  );
  const stepIndex = $derived(isMediaLibraryImport && currentStep === 4 ? 3 : currentStep);
</script>

{#snippet intro(title: string, text?: string)}
  <div class="flex flex-col gap-0.5">
    <h3 class="font-bold">{title}</h3>
    {#if text}<p class="text-muted-foreground text-[13px]">{text}</p>{/if}
  </div>
{/snippet}

{#snippet fieldSelect(key: MappingKey, types: string[])}
  <Select.Root
    type="single"
    value={fieldMappings[key]}
    onValueChange={(value) => (fieldMappings[key] = value)}
  >
    <Select.Trigger id="map-{key}" class="w-full">
      {fieldLabel(key) || m.wp_dont_import()}
    </Select.Trigger>
    <Select.Content>
      <Select.Item value="">{m.wp_dont_import()}</Select.Item>
      {#each availableFields.filter((f) => types.includes(f.type)) as field (field.key)}
        <Select.Item value={field.key}>{field.label} ({field.type})</Select.Item>
      {/each}
    </Select.Content>
  </Select.Root>
{/snippet}

{#snippet stripHtml(key: 'content' | 'excerpt')}
  {#if fieldMappings[key]}
    <div class="flex items-center gap-2">
      <Checkbox id="{key}-strip-html" bind:checked={stripHtmlOptions[key]} />
      <Label for="{key}-strip-html" class="text-muted-foreground text-[13px] font-normal">
        {m.wp_strip_html()}
      </Label>
    </div>
  {/if}
{/snippet}

{#snippet statusSelect(key: StatusKey, label: string)}
  <div class="flex flex-col gap-1.5">
    <Label for="status-{key}" class="text-muted-foreground text-[13px] font-normal">{label}</Label>
    <Select.Root
      type="single"
      value={statusMapping[key]}
      onValueChange={(value) => (statusMapping[key] = value)}
    >
      <Select.Trigger id="status-{key}" class="w-full">
        {statusLabels[statusMapping[key]] ?? statusMapping[key]}
      </Select.Trigger>
      <Select.Content>
        {#each Object.entries(statusLabels) as [value, text] (value)}
          <Select.Item {value}>{text}</Select.Item>
        {/each}
      </Select.Content>
    </Select.Root>
  </div>
{/snippet}

{#snippet option(id: string, label: string, checked: boolean, set: (v: boolean) => void)}
  <div class="flex items-center gap-2">
    <Checkbox {id} {checked} onCheckedChange={set} />
    <Label for={id} class="font-normal">{label}</Label>
  </div>
{/snippet}

{#snippet summary(lines: [string, string][])}
  <dl class="flex flex-col gap-1 text-sm">
    {#each lines as [term, value] (term)}
      <div class="flex justify-between gap-4">
        <dt class="text-muted-foreground">{term}</dt>
        <dd class="text-right">{value}</dd>
      </div>
    {/each}
  </dl>
{/snippet}

{#snippet actions(
  back: number | null,
  next: () => void,
  label: string,
  disabled: boolean,
  busy = false
)}
  <div class="flex justify-end gap-2">
    {#if back !== null}
      <Button variant="outline" onclick={() => goToStep(back)}>{m.wp_button_back()}</Button>
    {/if}
    <Button onclick={next} {disabled}>
      {#if busy}<WakeLoader {label} />{/if}
      {label}
    </Button>
  </div>
{/snippet}

<div class="flex flex-col gap-8">
  <div class="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
    <h2 class="text-lg font-bold">
      {isMediaLibraryImport
        ? m.wp_import_title_media()
        : m.wp_import_title_collection({ collection: collectionSlug })}
    </h2>
    <ol class="text-muted-foreground flex flex-wrap gap-x-4 text-[13px]">
      {#each steps as step, i (step)}
        <li
          class={[i + 1 <= stepIndex && 'text-primary', i + 1 === stepIndex && 'font-semibold']}
          aria-current={i + 1 === stepIndex ? 'step' : undefined}
        >
          {step}
        </li>
      {/each}
    </ol>
  </div>

  <!-- Step 1: connect -->
  {#if currentStep === 1}
    <section class="flex flex-col gap-3">
      <SettingsCard>
        <SettingRow id="base-url" label={m.wp_field_site_url()} hint={m.wp_field_site_url_help()}>
          <Input
            id="base-url"
            type="url"
            placeholder={m.wp_field_site_url_placeholder()}
            bind:value={apiConfig.baseUrl}
          />
        </SettingRow>
        <SettingRow
          id="username"
          label={m.wp_field_username()}
          hint={m.wp_field_credentials_help()}
        >
          <Input
            id="username"
            type="text"
            autocomplete="off"
            placeholder={m.wp_field_username_placeholder()}
            bind:value={apiConfig.username}
          />
        </SettingRow>
        <SettingRow id="password" label={m.wp_field_password()}>
          <Input
            id="password"
            type="password"
            autocomplete="off"
            placeholder={m.wp_field_password_placeholder()}
            bind:value={apiConfig.password}
          />
        </SettingRow>
      </SettingsCard>

      {#if previewError}
        <div
          class="bg-destructive/10 text-destructive flex items-start gap-3 rounded-xl p-4 text-sm"
        >
          <CircleAlert class="mt-0.5 size-4 shrink-0" />
          {previewError}
        </div>
      {/if}

      {@render actions(
        null,
        fetchPreview,
        loadingPreview ? m.wp_connecting() : m.wp_button_connect(),
        !isApiConfigValid || loadingPreview,
        loadingPreview
      )}
    </section>
  {/if}

  <!-- Step 2: what to import -->
  {#if currentStep === 2 && previewData}
    <SettingsSection title={m.wp_select_what()}>
      <SettingsCard>
        {#if isMediaLibraryImport}
          <SettingRow label={m.wp_import_media_heading()} hint={m.wp_import_media_description()}>
            <div class="flex items-center justify-between gap-3 rounded-lg border p-3">
              <div class="flex flex-col">
                <span class="text-sm font-medium">{m.wp_import_media_label()}</span>
                <span class="text-muted-foreground text-xs">{m.wp_import_media_meta()}</span>
              </div>
              <Badge variant="outline">{m.wp_badge_ready()}</Badge>
            </div>
          </SettingRow>
        {:else}
          <SettingRow
            label={m.wp_select_post_types_heading()}
            hint={m.wp_select_post_types_description()}
          >
            <div class="flex flex-col gap-2" role="radiogroup">
              {#each previewData.postTypes as postType (postType.name)}
                <label
                  class={[
                    'flex cursor-pointer items-center gap-3 rounded-lg border p-3',
                    selectedPostType === postType.name && 'border-primary bg-primary/5'
                  ]}
                >
                  <input
                    type="radio"
                    name="post-type"
                    value={postType.name}
                    bind:group={selectedPostType}
                    class="accent-primary size-4"
                  />
                  <span class="flex min-w-0 flex-col">
                    <span class="text-sm font-medium">{postType.label}</span>
                    <span class="text-muted-foreground text-xs">
                      {m.wp_post_type_available({ name: postType.name })}
                    </span>
                  </span>
                </label>
              {/each}
            </div>
          </SettingRow>
        {/if}
      </SettingsCard>

      {@render actions(
        1,
        () => goToStep(isMediaLibraryImport ? 4 : 3),
        isMediaLibraryImport ? m.wp_button_continue_import() : m.wp_button_continue_mapping(),
        !canProceedToMapping
      )}
    </SettingsSection>
  {/if}

  <!-- Step 3: field mapping, skipped for the media library -->
  {#if currentStep === 3 && !isMediaLibraryImport}
    <section class="flex flex-col gap-3">
      {#if loadingFields}
        <p class="text-muted-foreground flex items-center gap-2 text-sm">
          <WakeLoader label={m.wp_loading_fields()} />
          {m.wp_loading_fields()}
        </p>
      {:else if availableFields.length > 0}
        {@render intro(
          m.wp_field_mapping_for({ label: selectedPostTypeData?.label || selectedPostType }),
          m.wp_field_mapping_description({ type: selectedPostType })
        )}
        <SettingsCard>
          <SettingRow id="map-content" label={m.wp_field_content()}>
            {@render fieldSelect('content', ['wysiwyg', 'textarea', 'text'])}
            {@render stripHtml('content')}
          </SettingRow>
          <SettingRow id="map-excerpt" label={m.wp_field_excerpt()}>
            {@render fieldSelect('excerpt', ['wysiwyg', 'textarea', 'text'])}
            {@render stripHtml('excerpt')}
          </SettingRow>
          <SettingRow id="map-featured_image" label={m.wp_field_featured_image()}>
            {@render fieldSelect('featured_image', ['file', 'image'])}
          </SettingRow>
          <SettingRow id="map-categories" label={m.wp_field_categories()}>
            {@render fieldSelect('categories', ['relation'])}
          </SettingRow>
          <SettingRow label={m.wp_status_mapping()}>
            <div class="grid gap-3 sm:grid-cols-3">
              {@render statusSelect('publish', m.wp_status_published_arrow())}
              {@render statusSelect('draft', m.wp_status_draft_arrow())}
              {@render statusSelect('private', m.wp_status_private_arrow())}
            </div>
          </SettingRow>
          <SettingRow label={m.wp_options_heading()}>
            {@render option(
              'create-categories',
              m.wp_option_create_categories(),
              createCategories,
              (v) => (createCategories = v)
            )}
            {@render option(
              'create-tags',
              m.wp_option_create_tags(),
              createTags,
              (v) => (createTags = v)
            )}
            {@render option(
              'skip-existing-slugs',
              m.wp_option_skip_duplicates(),
              skipExistingSlugs,
              (v) => (skipExistingSlugs = v)
            )}
            {@render option(
              'try-author-matching',
              m.wp_option_match_authors(),
              tryEmailMatching,
              (v) => (tryEmailMatching = v)
            )}
          </SettingRow>
        </SettingsCard>
      {/if}

      {@render actions(
        2,
        () => goToStep(4),
        m.wp_button_continue_summary(),
        availableFields.length === 0
      )}
    </section>
  {/if}

  <!-- Step 4: summary and import -->
  {#if currentStep === 4}
    <section class="flex flex-col gap-3">
      {@render intro(m.wp_ready_title())}
      <SettingsCard>
        <SettingRow label={m.wp_summary_heading()}>
          {#if isMediaLibraryImport}
            <span class="text-sm font-medium">{m.wp_import_media_label()}</span>
            <span class="text-muted-foreground text-[13px]">{m.wp_import_media_meta()}</span>
          {:else}
            <span class="text-sm font-medium">
              {selectedPostTypeData?.label || selectedPostType}
            </span>
            <span class="text-muted-foreground text-[13px]">
              {m.wp_summary_post_type({ type: selectedPostType })}
            </span>
          {/if}
        </SettingRow>
        {#if isMediaLibraryImport}
          <SettingRow label={m.wp_media_import_heading()}>
            {@render summary([
              [m.wp_label_import_type(), m.wp_value_media_only()],
              [m.wp_label_metadata(), m.wp_value_metadata()],
              [m.wp_label_duplicates(), m.wp_value_duplicates_skipped()]
            ])}
          </SettingRow>
        {:else}
          <SettingRow label={m.wp_field_mappings_heading()}>
            {@render summary([
              [
                m.wp_label_content(),
                fieldMappings.content
                  ? `${fieldLabel('content')} (${stripHtmlOptions.content ? m.wp_strip_html() : m.wp_keep_html()})`
                  : m.wp_not_imported()
              ],
              [
                m.wp_label_excerpt(),
                fieldMappings.excerpt
                  ? `${fieldLabel('excerpt')} (${stripHtmlOptions.excerpt ? m.wp_strip_html() : m.wp_keep_html()})`
                  : m.wp_not_imported()
              ],
              [m.wp_label_featured_image(), fieldLabel('featured_image') || m.wp_not_imported()],
              [m.wp_label_categories(), fieldLabel('categories') || m.wp_not_imported()]
            ])}
          </SettingRow>
          <SettingRow label={m.wp_options_summary_heading()}>
            {@render summary([
              [
                m.wp_label_create_categories(),
                createCategories ? m.wp_value_yes() : m.wp_value_no()
              ],
              [m.wp_label_create_tags(), createTags ? m.wp_value_yes() : m.wp_value_no()],
              [
                m.wp_label_skip_duplicates(),
                skipExistingSlugs ? m.wp_value_yes() : m.wp_value_no()
              ],
              [
                m.wp_label_author_matching(),
                tryEmailMatching ? m.wp_author_match_name() : m.wp_author_match_current()
              ]
            ])}
          </SettingRow>
        {/if}
      </SettingsCard>

      {@render actions(
        isMediaLibraryImport ? 2 : 3,
        startImport,
        importing ? m.wp_importing_dots() : m.wp_button_start_import(),
        importing,
        importing
      )}
    </section>
  {/if}

  {#if importing}
    <SettingsCard>
      <SettingRow label={m.wp_importing_dots()} hint={importStatus}>
        <Progress value={importProgress} />
        {#if importProgress > 0}
          <p class="text-muted-foreground text-[13px]">
            {m.wp_progress_complete({ percent: importProgress })}
          </p>
        {/if}
      </SettingRow>
    </SettingsCard>
  {/if}

  {#if importResult}
    <SettingsCard title={m.wp_results_title()}>
      <div class="grid grid-cols-2 gap-4 p-5 md:grid-cols-4">
        {#each resultStats as stat (stat.label)}
          <div class="flex flex-col gap-0.5">
            <span class={['text-2xl font-bold tabular-nums', stat.tone]}>{stat.count}</span>
            <span class="text-muted-foreground text-[13px]">{stat.label}</span>
          </div>
        {/each}
      </div>
      {#if importResult.errors.length > 0}
        <SettingRow label={m.wp_results_errors_label({ count: importResult.errors.length })}>
          <ul class="text-destructive flex max-h-40 flex-col gap-1 overflow-y-auto text-sm">
            {#each importResult.errors as error, index (index)}
              <li>{error}</li>
            {/each}
          </ul>
        </SettingRow>
      {/if}
    </SettingsCard>
  {/if}
</div>
