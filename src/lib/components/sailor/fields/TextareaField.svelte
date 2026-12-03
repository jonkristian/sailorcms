<script lang="ts">
  import { Textarea } from 'sailorcms/components/ui/textarea/index.js';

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

<Textarea
  {id}
  aria-describedby={describedBy}
  {value}
  {placeholder}
  {required}
  class="min-h-[120px]"
  oninput={(e) => onChange((e.target as HTMLTextAreaElement).value)}
/>
