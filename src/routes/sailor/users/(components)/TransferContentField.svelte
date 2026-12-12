<script lang="ts">
  import * as Select from 'sailorcms/components/ui/select/index.js';
  import { Label } from 'sailorcms/components/ui/label/index.js';
  import { m } from '$sailor/i18n';

  type Candidate = { id: string; name?: string | null; email?: string | null };

  /** Who takes over a deleted user's content; nobody means it's deleted with them. */
  let {
    value = $bindable(''),
    candidates,
    deleteHint
  }: {
    value?: string;
    candidates: Candidate[];
    /** What happens to the content when nobody is picked. */
    deleteHint: string;
  } = $props();

  const id = $props.id();
  const picked = $derived(candidates.find((user) => user.id === value));
  const nameOf = (user: Candidate) => user.name || user.email || '';
</script>

{#if candidates.length > 0}
  <div class="flex flex-col gap-2">
    <Label for={id}>{m.users_transfer_content_label()}</Label>
    <Select.Root type="single" {value} onValueChange={(next) => (value = next || '')}>
      <Select.Trigger {id} class="w-full">
        {picked ? nameOf(picked) : m.users_transfer_select_placeholder()}
      </Select.Trigger>
      <Select.Content>
        {#each candidates as user (user.id)}
          <Select.Item value={user.id}>{nameOf(user)}</Select.Item>
        {/each}
      </Select.Content>
    </Select.Root>
    <p class="text-muted-foreground text-hint">
      {picked ? m.users_transfer_will_transfer({ name: nameOf(picked) }) : deleteHint}
    </p>
  </div>
{:else}
  <p class="text-muted-foreground text-hint">{m.users_no_adoption_candidates()}</p>
{/if}
