<script lang="ts">
  import { plainTitle } from 'sailorcms/core/content/display';
  import OverlayLoader from 'sailorcms/components/sailor/OverlayLoader.svelte';
  import GlobalEditor from '../../(components)/GlobalEditor.svelte';
  import { saveGlobal } from '../../data.remote.js';

  const { data }: { data: any } = $props();
</script>

<svelte:head>
  <title>{data.global.name.singular} - Sailor CMS</title>
</svelte:head>

<OverlayLoader>
  <!-- Fresh per item and language, so changes don't carry over -->
  {#key `${data.item?.id}:${data.currentLocale}`}
    <GlobalEditor
      global={data.global}
      item={data.item}
      isNew={data.isNewItem}
      title={plainTitle(data.item?.title) || data.global.name.singular}
      back={{ label: data.global.name.plural, href: `/sailor/globals/${data.slug}` }}
      locale={data}
      readonly={!!data.global.options?.readonly}
      save={(values, expected) =>
        saveGlobal({
          globalSlug: data.global.slug,
          itemId: data.item.id,
          data: values,
          locale: data.currentLocale ?? undefined,
          expected
        })}
    />
  {/key}
</OverlayLoader>
