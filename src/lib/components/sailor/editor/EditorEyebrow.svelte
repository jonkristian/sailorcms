<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import * as DropdownMenu from 'sailorcms/components/ui/dropdown-menu/index.js';
  import { m } from '$sailor/i18n';
  import { getStatusBadge } from 'sailorcms/core/ui/status-badge';
  import { languageName } from 'sailorcms/core/ui/language-name';
  import LanguageMenu from './LanguageMenu.svelte';
  import StatusDot from '../StatusDot.svelte';

  /**
   * The line above an item's title: the way back to its list, its status and the language
   * being edited. The status opens a menu of the other statuses; the language opens a list
   * of the item's languages, marking the ones still to translate.
   */
  let {
    back,
    status,
    statuses = [],
    onStatus,
    locales = [],
    current = null,
    translated = []
  }: {
    back: { label: string; href: string };
    status?: string | null;
    /** Statuses to pick from; without them the status is just shown. */
    statuses?: string[];
    onStatus?: (next: string) => void;
    locales?: string[];
    current?: string | null;
    translated?: string[];
  } = $props();

  const missing = $derived(
    locales.filter((code) => code !== current && !translated.includes(code))
  );
</script>

{#snippet sep()}<span aria-hidden="true">/</span>{/snippet}

<div class="text-muted-foreground text-hint flex flex-wrap items-center gap-x-2 gap-y-1">
  <a href={back.href} class="hover:text-foreground">{back.label}</a>
  {#if status}
    {@render sep()}
    {#if statuses.length > 1 && onStatus}
      <DropdownMenu.Root>
        <DropdownMenu.Trigger class="hover:text-foreground flex items-center gap-1">
          <StatusDot {status} /><ChevronDown class="size-3.5" />
        </DropdownMenu.Trigger>
        <DropdownMenu.Content align="start" class="w-48">
          <DropdownMenu.Label>{m.editor_status_label()}</DropdownMenu.Label>
          <DropdownMenu.RadioGroup value={status} onValueChange={(next) => next && onStatus(next)}>
            {#each statuses as value (value)}
              <DropdownMenu.RadioItem {value}>{getStatusBadge(value).label}</DropdownMenu.RadioItem>
            {/each}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Root>
    {:else}
      <StatusDot {status} />
    {/if}
  {/if}
  {#if current && locales.length > 1}
    {@render sep()}
    <LanguageMenu {locales} {current} {translated} />
    {#if missing.length === 1}
      <span class="text-warning">
        {m.editor_language_missing_one({ name: languageName(missing[0]) })}
      </span>
    {:else if missing.length > 1}
      <span class="text-warning">{m.editor_language_missing_many({ count: missing.length })}</span>
    {/if}
  {/if}
</div>
