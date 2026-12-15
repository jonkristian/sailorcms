<script lang="ts">
  import { Input } from 'sailorcms/components/ui/input/index.js';
  import { anchorId } from 'sailorcms/core/content/anchors';
  import { m } from '$sailor/i18n';

  /** A block's or group's anchor, tidied into a valid id when the field is left. */
  let {
    value,
    onChange
  }: { value: string | null | undefined; onChange: (anchor: string | null) => void } = $props();

  const uid = $props.id();
  const id = $derived(anchorId(value));
</script>

<div class="flex flex-col gap-2">
  <label for="{uid}-anchor" class="text-muted-foreground text-xs">{m.anchor_label()}</label>
  <Input
    id="{uid}-anchor"
    value={value ?? ''}
    placeholder={m.anchor_placeholder()}
    autocomplete="off"
    spellcheck={false}
    oninput={(event) => onChange(event.currentTarget.value || null)}
    onchange={() => onChange(id || null)}
  />
  {#if id}
    <p class="text-muted-foreground text-hint">{m.anchor_hint({ anchor: id })}</p>
  {/if}
</div>
