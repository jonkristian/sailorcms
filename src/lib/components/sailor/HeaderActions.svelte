<script lang="ts">
  import { page } from '$app/state';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import PayloadPreview from './PayloadPreview.svelte';
  import HeaderActionButton from './HeaderActionButton.svelte';
  import HeaderRevisionsButton from './HeaderRevisionsButton.svelte';

  /** Actions a page's server load declares in `headerActions`: previews and revisions. */
  type HeaderAction =
    | { type: 'payload-preview'; props: Record<string, unknown> }
    | { type: 'preview-link'; props: { title: string; href: string } };

  const actions = $derived((page.data.headerActions ?? []) as HeaderAction[]);
</script>

{#each actions as action, i (action.type + i)}
  {#if action.type === 'payload-preview'}
    <PayloadPreview {...action.props as any} />
  {:else if action.type === 'preview-link'}
    <HeaderActionButton icon={ExternalLink} title={action.props.title} href={action.props.href} />
  {/if}
{/each}
<HeaderRevisionsButton />
