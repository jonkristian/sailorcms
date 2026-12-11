<script lang="ts">
  import Page from 'sailorcms/components/sailor/Page.svelte';
  import type { PageData } from './$types';
  import LinkList from 'sailorcms/components/sailor/LinkList.svelte';
  import LinkRow from 'sailorcms/components/sailor/LinkRow.svelte';
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import { m } from '$sailor/i18n';

  const { data }: { data: PageData } = $props();
</script>

<svelte:head>
  <title>{m.globals_page_title()} - Sailor CMS</title>
</svelte:head>

<Page narrow>
  {#snippet header()}
    <Header title={m.globals_page_title()} description={m.globals_page_description()} />
  {/snippet}

  <LinkList>
    {#each data.globals as global (global.slug)}
      <LinkRow
        href="/sailor/globals/{global.slug}"
        label={global.name.plural}
        description={global.description}
      />
    {/each}
  </LinkList>
</Page>
