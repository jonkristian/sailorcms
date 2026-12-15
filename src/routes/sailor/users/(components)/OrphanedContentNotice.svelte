<script lang="ts">
  import Callout from 'sailorcms/components/sailor/Callout.svelte';
  import UserX from '@lucide/svelte/icons/user-x';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import * as Select from 'sailorcms/components/ui/select/index.js';
  import { page } from '$app/state';
  import { invalidateAll } from '$app/navigation';
  import { toast } from 'sailorcms/core/ui/toast';
  import { m } from '$sailor/i18n';
  import { adoptOrphans } from '../data.remote.js';

  type Candidate = { id: string; name?: string | null; email?: string | null };

  /** Items and files whose author is gone, with a way to give them to someone. */
  let { count, candidates }: { count: number; candidates: Candidate[] } = $props();

  const me = $derived(page.data.user?.id as string | undefined);
  let chosen = $state('');
  const target = $derived(chosen || me || candidates[0]?.id || '');
  const picked = $derived(candidates.find((user) => user.id === target));
  const nameOf = (user: Candidate) => user.name || user.email || '';
  let busy = $state(false);

  async function assign() {
    if (!picked) return;
    busy = true;
    try {
      const result = await adoptOrphans({ userId: picked.id });
      if (!result.success) {
        toast.error(result.error ?? m.toast_generic_error());
        return;
      }
      const adopted = result.adopted ?? 0;
      const name = nameOf(picked);
      toast.success(
        adopted === 1
          ? m.users_orphans_assigned_one({ name })
          : m.users_orphans_assigned({ count: adopted, name })
      );
      await invalidateAll();
    } finally {
      busy = false;
    }
  }
</script>

<Callout tone="note" icon={UserX}>
  <p>{count === 1 ? m.users_orphans_notice_one() : m.users_orphans_notice({ count })}</p>
  {#snippet action()}
    <Select.Root type="single" value={target} onValueChange={(next) => (chosen = next || '')}>
      <Select.Trigger size="sm" class="w-40" aria-label={m.users_transfer_content_label()}>
        <span class="truncate">{picked ? nameOf(picked) : ''}</span>
      </Select.Trigger>
      <Select.Content>
        {#each candidates as user (user.id)}
          <Select.Item value={user.id}>
            {user.id === me ? m.users_transfer_you({ name: nameOf(user) }) : nameOf(user)}
          </Select.Item>
        {/each}
      </Select.Content>
    </Select.Root>
    <Button size="sm" onclick={assign} disabled={busy || !picked}>
      {m.users_orphans_assign()}
    </Button>
  {/snippet}
</Callout>
