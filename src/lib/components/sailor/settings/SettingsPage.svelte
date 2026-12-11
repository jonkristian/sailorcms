<script lang="ts">
  import type { ComponentProps, Snippet } from 'svelte';
  import Menu from '@lucide/svelte/icons/menu';
  import * as Sheet from 'sailorcms/components/ui/sheet/index.js';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { m } from '$sailor/i18n';
  import Header from '../Header.svelte';
  import EditorLayout from '../editor/EditorLayout.svelte';
  import SidePanel from '../editor/SidePanel.svelte';
  import { isPower } from '../editor/editor-layout.svelte';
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
  const power = $derived(isPower());
  let menuOpen = $state(false);
</script>

{#snippet infoLine()}
  <p class="text-muted-foreground text-hint">{info}</p>
{/snippet}

<Header
  {...header}
  title={shell.title}
  description={shell.description}
  contained={false}
  compact={power}
  meta={info ? infoLine : undefined}
>
  {#snippet eyebrow()}
    <a href="/sailor/settings" class="text-muted-foreground hover:text-foreground text-hint">
      {m.settings_page_title()}
    </a>
  {/snippet}
  {#snippet actions()}
    {@render pageActions?.()}
    <!-- Below xl the menu opens as a sheet, and closes on a pick -->
    <Sheet.Root bind:open={menuOpen}>
      <Sheet.Trigger>
        {#snippet child({ props })}
          <Button {...props} variant="outline" size="lg" class="xl:hidden">
            <Menu />{m.settings_nav_open_menu()}
          </Button>
        {/snippet}
      </Sheet.Trigger>
      <Sheet.Content side="right" class="w-72 p-0">
        <Sheet.Header class="border-b px-4 py-3">
          <Sheet.Title>{m.settings_nav_open_menu()}</Sheet.Title>
        </Sheet.Header>
        <div class="overflow-y-auto p-3">{@render shell.nav(() => (menuOpen = false))}</div>
      </Sheet.Content>
    </Sheet.Root>
  {/snippet}
</Header>

{#snippet menu()}{@render shell.nav()}{/snippet}

<EditorLayout fill aside={menu}>
  <div class="flex flex-1 flex-col gap-6 md:flex-row xl:gap-8">
    <div class="flex max-w-6xl min-w-0 flex-1 flex-col gap-8 pt-4 pb-12">{@render children()}</div>
    {#if side}
      <SidePanel>{@render side()}</SidePanel>
    {/if}
  </div>
</EditorLayout>
