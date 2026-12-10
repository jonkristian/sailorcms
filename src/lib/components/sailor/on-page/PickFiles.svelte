<!--
  The admin's file picker for a field on the page: it holds the pick while the
  sheet is open, and closing the sheet hands it back.
-->
<script lang="ts">
  import FilePicker from 'sailorcms/components/sailor/files/file-picker.svelte';
  import { pickedIds, type PickValue } from 'sailorcms/core/files/file-picking.svelte';

  type Props = {
    multiple: boolean;
    value: string[];
    onclose: (ids: string[]) => void;
  };

  let { multiple, value: initial, onclose }: Props = $props();

  // Seeded once from what the field holds; the picker owns the pick from then on
  // svelte-ignore state_referenced_locally
  let value = $state<PickValue>(multiple ? [...initial] : (initial[0] ?? ''));
</script>

<FilePicker
  fileType="image"
  {multiple}
  {value}
  open
  onSelect={(next) => (value = next)}
  onOpenChange={(open) => {
    if (!open) onclose(pickedIds($state.snapshot(value)));
  }}
/>
