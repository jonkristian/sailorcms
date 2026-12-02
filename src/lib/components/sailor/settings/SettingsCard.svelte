<script lang="ts">
  import type { Snippet } from 'svelte';
  import SettingsSection from './SettingsSection.svelte';

  /** A card of setting rows; `danger` for the ones that can't be undone. */
  let {
    title,
    description,
    danger = false,
    children
  }: { title?: string; description?: string; danger?: boolean; children: Snippet } = $props();
</script>

<SettingsSection {title} {description}>
  <div
    class={[
      'bg-card divide-border flex flex-col divide-y rounded-xl ring-1',
      danger ? 'ring-destructive/40' : 'ring-border'
    ]}
  >
    {@render children()}
  </div>
</SettingsSection>
