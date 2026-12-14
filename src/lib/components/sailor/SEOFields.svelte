<script lang="ts" module>
  import { plainTitle } from 'sailorcms/core/content/display';

  /** Point the SEO fields back at the page's own title and excerpt. */
  export function refreshSeoFromContent(
    formData: Record<string, any>,
    titleValue: string | undefined,
    onChange: (field: string, value: any) => void
  ) {
    const pageTitle = plainTitle(formData.title || titleValue || '');
    const autoValues = {
      meta_title: pageTitle,
      meta_description: formData.excerpt || '',
      og_title: pageTitle,
      og_description: formData.excerpt || '',
      og_image: '',
      noindex: false
    };
    for (const [key, value] of Object.entries(autoValues)) onChange(key, value);
  }
</script>

<script lang="ts">
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import FieldRenderer from 'sailorcms/components/sailor/fields/FieldRenderer.svelte';
  import { m } from '$sailor/i18n';

  interface Props {
    formData: Record<string, any>;
    entityType: string;
    onChange: (field: string, value: any) => void;
    titleValue?: string;
    /** Show the refresh button above the fields; off where the holder has its own. */
    refresh?: boolean;
  }

  /**
   * The SEO fields, for a card or sheet to hold: what search engines and shared links
   * show, mirroring the page's title and excerpt until set, and a way back to that.
   */
  let { formData, entityType, onChange, titleValue, refresh = true }: Props = $props();

  // Fields that mirror page content when left empty. canonical_url is intentionally
  // excluded — it's a fully optional opt-in field; if empty, no canonical tag
  // is emitted at all.
  function getEffectiveValue(fieldKey: string) {
    const pageTitle = plainTitle(formData.title || titleValue || '');

    const autoValues = {
      meta_title: pageTitle,
      meta_description: formData.excerpt || '',
      og_title: pageTitle,
      og_description: formData.excerpt || ''
    };

    const userValue = formData[fieldKey];
    const autoValue = autoValues[fieldKey as keyof typeof autoValues];

    return userValue !== null && userValue !== undefined && userValue !== ''
      ? userValue
      : autoValue;
  }

  // SEO field definitions — labels/descriptions/placeholders are translated.
  const seoFields = $derived([
    {
      key: 'meta_title',
      field: {
        type: 'string',
        label: m.seo_meta_title_label(),
        description: m.seo_meta_title_description(),
        placeholder: m.seo_meta_title_placeholder()
      }
    },
    {
      key: 'meta_description',
      field: {
        type: 'textarea',
        label: m.seo_meta_description_label(),
        description: m.seo_meta_description_description(),
        placeholder: m.seo_meta_description_placeholder()
      }
    },
    {
      key: 'og_title',
      field: {
        type: 'string',
        label: m.seo_og_title_label(),
        description: m.seo_og_title_description(),
        placeholder: m.seo_og_title_placeholder()
      }
    },
    {
      key: 'og_description',
      field: {
        type: 'textarea',
        label: m.seo_og_description_label(),
        description: m.seo_og_description_description(),
        placeholder: m.seo_og_description_placeholder()
      }
    },
    {
      key: 'og_image',
      field: {
        type: 'file',
        label: m.seo_og_image_label(),
        description: m.seo_og_image_description(),
        file: {
          fileType: 'image',
          accept: 'image/*'
        }
      }
    },
    {
      key: 'canonical_url',
      field: {
        type: 'string',
        label: m.seo_canonical_url_label(),
        description: m.seo_canonical_url_description(),
        placeholder: m.seo_canonical_url_placeholder()
      }
    },
    {
      key: 'noindex',
      field: {
        type: 'boolean',
        label: m.seo_noindex_label(),
        description: m.seo_noindex_description()
      }
    }
  ]);
</script>

<div class="flex flex-col gap-6">
  {#if refresh}
    <Button
      variant="ghost"
      size="sm"
      class="text-muted-foreground -my-1 self-end"
      onclick={() => refreshSeoFromContent(formData, titleValue, onChange)}
    >
      <RefreshCw />{m.seo_refresh()}
    </Button>
  {/if}
  {#each seoFields as { key, field } (key)}
    <FieldRenderer
      {field}
      value={getEffectiveValue(key)}
      fieldKey={key}
      {titleValue}
      {entityType}
      onChange={(value) => onChange(key, value)}
    />
  {/each}
</div>
