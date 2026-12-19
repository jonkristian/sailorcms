<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import * as DropdownMenu from 'sailorcms/components/ui/dropdown-menu/index.js';
  import { page } from '$app/state';
  import { m } from '$sailor/i18n';
  import { languageName } from 'sailorcms/core/ui/language-name';
  import { withParams } from 'sailorcms/core/ui/url-params';

  /**
   * The content language being shown, opening a list of the others. Each link
   * keeps the page's other query parameters. `translated` marks the languages
   * an item has; leave it out where there's no single item.
   */
  let {
    locales,
    current,
    translated
  }: {
    locales: string[];
    current: string;
    translated?: string[];
  } = $props();

  const hrefFor = (code: string) => withParams(page.url, { locale: code });
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger
    class="text-foreground hover:text-primary-ink flex items-center gap-1 font-semibold"
    title={m.editor_language_label()}
  >
    {languageName(current)}<ChevronDown class="size-3.5" />
  </DropdownMenu.Trigger>
  <DropdownMenu.Content align="start" class="w-60">
    <DropdownMenu.Label>{m.editor_language_label()}</DropdownMenu.Label>
    {#each locales as code (code)}
      {const todo = $derived(translated && code !== current && !translated.includes(code))}
      <DropdownMenu.Item>
        {#snippet child({ props })}
          <a
            href={hrefFor(code)}
            {...props}
            aria-current={code === current ? 'page' : undefined}
            class={[props.class as string, code === current && 'font-semibold']}
          >
            <span class="flex-1">{languageName(code)}</span>
            {#if todo}
              <span class="text-warning text-xs">{m.editor_language_todo()}</span>
            {/if}
          </a>
        {/snippet}
      </DropdownMenu.Item>
    {/each}
  </DropdownMenu.Content>
</DropdownMenu.Root>
