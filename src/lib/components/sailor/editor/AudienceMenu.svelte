<script lang="ts">
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import * as DropdownMenu from 'sailorcms/components/ui/dropdown-menu/index.js';
  import type { AudienceConfig } from 'sailorcms/core/settings/audiences';
  import { m } from '$sailor/i18n';

  /**
   * The audience the page is shown for, by the language in the header: Everyone, or one
   * side, whose blocks alone the route and the editor then show.
   */
  let {
    config,
    value,
    onChange
  }: {
    config: AudienceConfig;
    /** The side, or null for everyone. */
    value: string | null;
    onChange: (side: string | null) => void;
  } = $props();

  // '*' stands for everyone: side values are slugs, so it can't clash
  const name = $derived(
    config.options.find((o) => o.value === value)?.label ?? m.audiences_everyone()
  );
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger
    class="text-foreground hover:text-primary-ink flex items-center gap-1 font-semibold"
    title={m.audiences_name({ name })}
  >
    {name}<ChevronDown class="size-3.5" />
  </DropdownMenu.Trigger>
  <DropdownMenu.Content align="start" class="w-60">
    <DropdownMenu.Label>{m.audiences_menu_label()}</DropdownMenu.Label>
    <DropdownMenu.RadioGroup
      value={value ?? '*'}
      onValueChange={(side) => onChange(side === '*' ? null : side)}
    >
      <DropdownMenu.RadioItem value="*">{m.audiences_everyone()}</DropdownMenu.RadioItem>
      {#each config.options as option (option.value)}
        <DropdownMenu.RadioItem value={option.value}>{option.label}</DropdownMenu.RadioItem>
      {/each}
    </DropdownMenu.RadioGroup>
  </DropdownMenu.Content>
</DropdownMenu.Root>
