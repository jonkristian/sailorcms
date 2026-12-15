<script lang="ts" module>
  /** The field's value for moving the content to the trash. */
  export const TRASH = 'trash';
</script>

<script lang="ts">
  import * as Select from 'sailorcms/components/ui/select/index.js';
  import { Label } from 'sailorcms/components/ui/label/index.js';
  import { page } from '$app/state';
  import { m } from '$sailor/i18n';

  type Candidate = { id: string; name?: string | null; email?: string | null };

  /** Where a deleted user's content goes: a user's id, or `TRASH`. */
  let {
    value = $bindable(''),
    candidates
  }: {
    /** Empty means the signed-in admin. */
    value?: string;
    candidates: Candidate[];
  } = $props();

  const id = $props.id();
  const me = $derived(page.data.user?.id as string | undefined);
  const current = $derived(value || me || TRASH);
  const picked = $derived(candidates.find((user) => user.id === current));
  const nameOf = (user: Candidate) => {
    const name = user.name || user.email || '';
    return user.id === me ? m.users_transfer_you({ name }) : name;
  };
</script>

<div class="flex flex-col gap-2">
  <Label for={id}>{m.users_transfer_content_label()}</Label>
  <Select.Root type="single" value={current} onValueChange={(next) => (value = next || '')}>
    <Select.Trigger {id} class="w-full">
      {picked ? nameOf(picked) : m.users_transfer_trash()}
    </Select.Trigger>
    <Select.Content>
      {#each candidates as user (user.id)}
        <Select.Item value={user.id}>{nameOf(user)}</Select.Item>
      {/each}
      <Select.Separator />
      <Select.Item value={TRASH}>{m.users_transfer_trash()}</Select.Item>
    </Select.Content>
  </Select.Root>
  <p class="text-muted-foreground text-hint">
    {picked
      ? m.users_transfer_will_transfer({ name: picked.name || picked.email || '' })
      : m.users_transfer_will_trash()}
  </p>
</div>
