<script lang="ts">
  import FilePicker from 'sailorcms/components/sailor/files/file-picker.svelte';
  import FileGallery from 'sailorcms/components/sailor/files/FileGallery.svelte';

  /** A file field: the picked files, and the picker to add or replace them. */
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

<FileGallery
  {ids}
  {multiple}
  {fileType}
  onChange={readonly ? undefined : set}
  onAdd={readonly ? undefined : () => (open = true)}
/>

<FilePicker
  {value}
  {multiple}
  {fileType}
  {open}
  onSelect={handlePickerSelect}
  onOpenChange={(isOpen: boolean) => (open = isOpen)}
/>
