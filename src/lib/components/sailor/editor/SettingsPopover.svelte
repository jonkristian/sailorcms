<script lang="ts">
  import type { Snippet } from 'svelte';
  import * as Popover from 'sailorcms/components/ui/popover/index.js';
  import Settings2 from '@lucide/svelte/icons/settings-2';
  import IconAction from './IconAction.svelte';

  /** The settings icon on a block or group, opening its settings. */
  let { title, children }: { title: string; children: Snippet } = $props();
</script>

<Popover.Root>
  <Popover.Trigger>
    {#snippet child({ props })}
      <IconAction icon={Settings2} label={title} {...props} />
    {/snippet}
  </Popover.Trigger>
  <Popover.Content class="w-80 p-3" align="end">
    <div class="flex flex-col gap-3">
      <p class="text-sm font-medium">{title}</p>
      {@render children()}
    </div>
  </Popover.Content>
</Popover.Root>
