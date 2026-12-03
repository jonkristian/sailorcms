<script lang="ts">
  import FilePicker from 'sailorcms/components/sailor/files/file-picker.svelte';
  import FileGallery from 'sailorcms/components/sailor/files/FileGallery.svelte';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { Plus } from '@lucide/svelte';
  import { m } from '$sailor/i18n';

  /** A file field: its label, the picked files, and the picker to add more. */
  let {
    value = $bindable(''),
    field,
    onChange,
    readonly = false
  }: {
    value?: string | string[];
    field: any;
    onChange: (value: string | string[]) => void;
    readonly?: boolean;
  } = $props();

  // Support both field.items (preferred) and field.file (legacy) for configuration
  const fileOptions = $derived(field.items || field.file || {});
  const multiple = $derived(!!fileOptions.multiple);
  const fileType = $derived(fileOptions.fileType || 'all');

  let open = $state(false);
  const ids = $derived(Array.isArray(value) ? value : value ? [value] : []);

  function set(next: string[]) {
    const nextValue = multiple ? next : (next[0] ?? '');
    value = nextValue;
    onChange(nextValue);
  }

  function handlePickerSelect(picked: string | string[]) {
    if (!multiple) {
      set(picked && picked !== value ? [picked as string] : []);
    } else if (Array.isArray(picked)) {
      set(picked);
    } else {
      set(ids.includes(picked) ? ids.filter((id) => id !== picked) : [...ids, picked]);
    }
  }
</script>

<div class="flex flex-col gap-2">
  <div class="flex items-center gap-2">
    <span class="text-sm font-medium">{field.label || m.file_field_label()}</span>
    {#if !readonly}
      <Button
        type="button"
        variant="default"
        size="icon"
        class="size-6 rounded-full"
        onclick={() => (open = true)}
        title={multiple ? m.file_field_select_many_title() : m.file_field_select_one_title()}
      >
        <Plus class="size-3" />
      </Button>
    {/if}
  </div>

  <FileGallery {ids} {multiple} {fileType} onChange={readonly ? undefined : set} />

  <FilePicker
    {value}
    {multiple}
    {fileType}
    {open}
    onSelect={handlePickerSelect}
    onOpenChange={(isOpen: boolean) => (open = isOpen)}
  />
</div>
