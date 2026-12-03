<script lang="ts">
  import { Input } from 'sailorcms/components/ui/input/index.js';

  const {
    value,
    placeholder,
    required,
    onChange,
    id,
    describedBy
  }: {
    value: string;
    placeholder?: string;
    required?: boolean;
    onChange: (value: string) => void;
    id?: string;
    /** Id of a description to announce with the field. */
    describedBy?: string;
  } = $props();
</script>

<Input
  type="text"
  {id}
  aria-describedby={describedBy}
  {value}
  {placeholder}
  {required}
  oninput={(e) => onChange((e.target as HTMLInputElement).value)}
/>
