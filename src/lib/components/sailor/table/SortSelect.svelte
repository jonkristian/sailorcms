<script lang="ts">
  import * as Select from 'sailorcms/components/ui/select/index.js';
  import { m } from '$sailor/i18n';

  /** "Sort" and a dropdown of the orders a list offers. */
  let {
    value,
    options,
    onChange
  }: {
    value: string;
    options: { value: string; label: string }[];
    onChange: (value: string) => void;
  } = $props();
</script>

<span class="text-muted-foreground text-hint">{m.collections_sort_label()}</span>
<Select.Root type="single" {value} onValueChange={(next) => next && onChange(next)}>
  <Select.Trigger>
    {options.find((o) => o.value === value)?.label ?? m.common_unknown()}
  </Select.Trigger>
  <Select.Content>
    {#each options as option (option.value)}
      <Select.Item value={option.value}>{option.label}</Select.Item>
    {/each}
  </Select.Content>
</Select.Root>
