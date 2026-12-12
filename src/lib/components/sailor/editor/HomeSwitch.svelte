<script lang="ts">
  import { confirm } from 'sailorcms/core/ui/confirm.svelte';
  import { Switch } from 'sailorcms/components/ui/switch/index.js';
  import House from '@lucide/svelte/icons/house';
  import { m } from '$sailor/i18n';
  import SheetRow from './SheetRow.svelte';
  import { toast } from 'sailorcms/core/ui/toast';
  import { getHomePage, setHomePage } from 'sailorcms/remote/collections.remote.js';

  /**
   * "Show at the site's root address": makes this item the home page, taking it from
   * whichever item had it, or switched off goes back to the one declared in
   * templates/settings.ts. `row` is the property sheet's look, for power editing.
   */
  let {
    collectionSlug,
    itemId,
    row = false
  }: { collectionSlug: string; itemId: string; row?: boolean } = $props();

  const id = $props.id();

  const home = getHomePage();
  const isHome = $derived(home.current?.itemId === itemId);
  let saving = $state(false);

  async function toggle(on: boolean) {
    if (
      on &&
      home.current &&
      !(await confirm({
        title: m.editor_home_label(),
        body: m.editor_home_replace_confirm(),
        confirmLabel: m.editor_home_make()
      }))
    )
      return;
    saving = true;
    try {
      const result = await setHomePage({ collectionSlug, itemId: on ? itemId : null });
      if (!result.success) throw new Error(result.error);
      toast.success(on ? m.toast_home_set() : m.toast_home_unset());
    } catch {
      toast.error(m.toast_home_failed());
    } finally {
      saving = false;
    }
  }
</script>

<!-- Bound both ways, so it stays as the saved home page says if the confirm is declined -->
{#snippet toggleSwitch(describedBy?: string)}
  <Switch
    {id}
    aria-describedby={describedBy}
    bind:checked={() => isHome, (on) => toggle(on)}
    disabled={saving || home.current === undefined}
  />
{/snippet}

{#if row}
  <SheetRow icon={House} label={m.editor_home_label()} for={id}>
    <div class="flex min-h-9 items-center gap-3">
      {@render toggleSwitch(`${id}-hint`)}
      <span id="{id}-hint" class="text-muted-foreground text-hint">{m.editor_home_hint()}</span>
    </div>
  </SheetRow>
{:else}
  <label class="flex items-start justify-between gap-3">
    <span class="flex flex-col gap-0.5">
      <span class="text-sm font-semibold">{m.editor_home_label()}</span>
      <span class="text-muted-foreground text-hint">{m.editor_home_hint()}</span>
    </span>
    {@render toggleSwitch()}
  </label>
{/if}
