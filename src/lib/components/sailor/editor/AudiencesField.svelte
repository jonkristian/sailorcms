<script lang="ts">
  import { Checkbox } from 'sailorcms/components/ui/checkbox/index.js';
  import { audiencesOf, audiencesValue } from 'sailorcms/core/content/audiences';
  import type { AudienceConfig } from 'sailorcms/core/settings/audiences';
  import { m } from '$sailor/i18n';

  /** Which audiences a block or group is shown to; none ticked means everyone. */
  let {
    config,
    value,
    onChange
  }: {
    config: AudienceConfig;
    value: unknown;
    onChange: (audiences: string | null) => void;
  } = $props();

  const uid = $props.id();
  const chosen = $derived(audiencesOf(value));

  function toggle(option: string, checked: boolean) {
    const next = checked ? [...chosen, option] : chosen.filter((v) => v !== option);
    // Kept in the settings' order, so the same sides always read the same way
    onChange(audiencesValue(config.options.map((o) => o.value).filter((v) => next.includes(v))));
  }
</script>

<div role="group" aria-labelledby="{uid}-label" class="flex flex-col gap-2">
  <span id="{uid}-label" class="text-muted-foreground text-xs">
    {config.label ?? m.audiences_label()}
  </span>
  {#each config.options as option (option.value)}
    <label for="{uid}-{option.value}" class="flex items-center gap-2 text-sm">
      <Checkbox
        id="{uid}-{option.value}"
        checked={chosen.includes(option.value)}
        onCheckedChange={(checked) => toggle(option.value, checked === true)}
      />
      {option.label}
    </label>
  {/each}
  {#if chosen.length === 0}
    <p class="text-muted-foreground text-hint">{m.audiences_hint()}</p>
  {/if}
</div>
