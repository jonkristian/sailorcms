<script lang="ts">
  import type { ComponentProps, Snippet } from 'svelte';
  import { m } from '$sailor/i18n';
  import Header from '../Header.svelte';
  import EditorLayout from '../editor/EditorLayout.svelte';
  import SidePanel from '../editor/SidePanel.svelte';
  import { getSettingsShell } from './settings-context';

  type HeaderProps = ComponentProps<typeof Header>;

  /**
   * A settings page, laid out like the editor: the header under Settings, the menu on the
   * left, what's there in the main column, and `side`, its setup and maintenance, in the
   * panel on the right. The title comes from the menu; `info` is a muted line under it, and
   * the add button, count and `actions` go to the header like on any page.
   */
  let {
    info,
    actions: pageActions,
    side,
    children,
    ...header
  }: Pick<
    HeaderProps,
    'itemCount' | 'showCountBadge' | 'showAddButton' | 'addLabel' | 'addButtonAction'
  > & {
    info?: string;
    actions?: Snippet;
    side?: Snippet;
    children: Snippet;
  } = $props();

  const shell = getSettingsShell();
</script>

{#snippet infoLine()}
  <p class="text-muted-foreground text-hint">{info}</p>
{/snippet}

<Header
  {...header}
  back={{ label: m.settings_page_title(), href: '/sailor/settings' }}
  title={shell.title}
  description={shell.description}
  contained={false}
  meta={info ? infoLine : undefined}
>
  {#snippet actions()}{@render pageActions?.()}{/snippet}
</Header>

{#snippet menu()}{@render shell.nav()}{/snippet}

<EditorLayout fill aside={menu}>
  <!-- Below xl, where the menu column is hidden, the menu is a row of pills -->
  <div class="xl:hidden">{@render shell.tabs()}</div>
  <div class="flex flex-1 flex-col gap-6 lg:flex-row xl:gap-8">
    <div class="flex max-w-6xl min-w-0 flex-1 flex-col gap-8 pt-4 pb-12">{@render children()}</div>
    {#if side}
      <SidePanel>{@render side()}</SidePanel>
    {/if}
  </div>
</EditorLayout>
