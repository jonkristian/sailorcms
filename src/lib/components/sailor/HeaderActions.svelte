<script lang="ts">
  import { page } from '$app/state';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import PayloadPreview from './PayloadPreview.svelte';
  import HeaderActionButton from './HeaderActionButton.svelte';
  import HeaderRevisionsButton from './HeaderRevisionsButton.svelte';
  import { siteLink } from './header-buttons';
  import { m } from '$sailor/i18n';

  /** Actions a page's server load declares in `headerActions`: previews and revisions. */
  type HeaderAction =
    | { type: 'payload-preview'; props: Record<string, unknown> }
    | { type: 'preview-link'; props: { title: string; href: string } };

  const actions = $derived((page.data.headerActions ?? []) as HeaderAction[]);
  const site = $derived(siteLink(page.data));
</script>

{#if site}
  <HeaderActionButton
    icon={ExternalLink}
    href={site}
    title={m.header_visit_site({ url: site.replace(/^https?:\/\//, '').replace(/\/$/, '') })}
  />
{/if}
{#each actions as action, i (action.type + i)}
  {#if action.type === 'payload-preview'}
    <PayloadPreview {...action.props as any} />
  {:else if action.type === 'preview-link'}
    <HeaderActionButton icon={ExternalLink} title={action.props.title} href={action.props.href} />
  {/if}
{/each}
<HeaderRevisionsButton />
