<script lang="ts">
  import type { Snippet } from 'svelte';
  import SettingsSection from './SettingsSection.svelte';
  import Card from '../Card.svelte';
  import { inSidePanel } from '../editor/SidePanel.svelte';

  /**
   * A card of setting rows; `danger` for the ones that can't be undone. Its rows lay out
   * by the card's width, so a card reads right in the main column and in a side panel,
   * where it goes without the box.
   */
  let {
    title,
    description,
    danger = false,
    children
  }: { title?: string; description?: string; danger?: boolean; children: Snippet } = $props();

  const plain = inSidePanel();
</script>

<SettingsSection {title} {description}>
  <Card divided {danger} {plain} class="@container flex flex-col">
    {@render children()}
  </Card>
</SettingsSection>
