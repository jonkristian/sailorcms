<script lang="ts">
  import FilePicker from 'sailorcms/components/sailor/files/file-picker.svelte';
  import FileGallery from 'sailorcms/components/sailor/files/FileGallery.svelte';
  import {
    cropOption,
    fileUseId,
    fileValueItems,
    type FileValueItem
  } from 'sailorcms/core/files/file-use';

  type Value = FileValueItem | FileValueItem[] | '';

  /**
   * A file field: the picked files, and the picker to add or replace them.
   * Items are ids, or ids with this use's own crop and alt text.
   */
  let {
    value = $bindable(''),
    field,
    onChange,
    readonly = false
  }: {
    value?: Value;
    field: any;
    onChange: (value: Value) => void;
    readonly?: boolean;
  } = $props();

  // Support both field.items (preferred) and field.file (legacy) for configuration
  const fileOptions = $derived(field.items || field.file || {});
  const multiple = $derived(!!fileOptions.multiple);
  const fileType = $derived(fileOptions.fileType || 'all');
  const crop = $derived(cropOption(field));

  let open = $state(false);
  const items = $derived(fileValueItems(value));
  const ids = $derived(items.map((item) => fileUseId(item)!));

  function set(next: FileValueItem[]) {
    const nextValue = multiple ? next : (next[0] ?? '');
    value = nextValue;
    onChange(nextValue);
  }

  /** Picked ids back to items, keeping the settings of files still picked. */
  function setIds(next: string[]) {
    set(next.map((id) => items.find((item) => fileUseId(item) === id) ?? id));
  }

  function handlePickerSelect(picked: string | string[]) {
    if (!multiple) {
      setIds(picked && picked !== ids[0] ? [picked as string] : []);
    } else if (Array.isArray(picked)) {
      setIds(picked);
    } else {
      setIds(ids.includes(picked) ? ids.filter((id) => id !== picked) : [...ids, picked]);
    }
  }
</script>

<FileGallery
  {items}
  {multiple}
  {fileType}
  {crop}
  onChange={readonly ? undefined : set}
  onAdd={readonly ? undefined : () => (open = true)}
/>

<FilePicker
  value={multiple ? ids : (ids[0] ?? '')}
  {multiple}
  {fileType}
  {open}
  onSelect={handlePickerSelect}
  onOpenChange={(isOpen: boolean) => (open = isOpen)}
/>
