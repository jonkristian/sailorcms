<script lang="ts" module>
  export interface RedirectDraft {
    id?: string;
    from: string;
    to: string;
    status: number;
    active: boolean;
  }
</script>

<script lang="ts">
  import WakeLoader from 'sailorcms/components/sailor/harbour/WakeLoader.svelte';
  import Field from 'sailorcms/components/sailor/Field.svelte';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { Input } from 'sailorcms/components/ui/input/index.js';
  import { Switch } from 'sailorcms/components/ui/switch/index.js';
  import * as Dialog from 'sailorcms/components/ui/dialog/index.js';
  import * as Select from 'sailorcms/components/ui/select/index.js';
  import { saveRedirectCommand } from 'sailorcms/remote/redirects.remote';
  import { toast } from 'sailorcms/core/ui/toast';
  import { m } from '$sailor/i18n';

  /** Add a redirect, or change one: from, to, status code and whether it's on. */
  let {
    open = $bindable(false),
    draft,
    statusCodes,
    onSaved
  }: {
    open?: boolean;
    /** The values to start from; without an id, a new redirect. A new draft resets the form. */
    draft: RedirectDraft;
    statusCodes: number[];
    onSaved: () => void;
  } = $props();

  let form = $derived({ ...draft });
  let problem = $derived.by((): string | null => {
    void draft;
    return null;
  });
  let saving = $state(false);

  const STATUS_LABELS: Record<number, () => string> = {
    301: m.redirects_status_301,
    302: m.redirects_status_302,
    307: m.redirects_status_307,
    308: m.redirects_status_308
  };

  const PROBLEMS: Record<string, () => string> = {
    from_invalid: m.redirects_problem_from_invalid,
    to_invalid: m.redirects_problem_to_invalid,
    same: m.redirects_problem_same,
    exists: m.redirects_problem_exists,
    loop: m.redirects_problem_loop
  };

  async function save(event: SubmitEvent) {
    event.preventDefault();
    saving = true;
    try {
      const result = await saveRedirectCommand({ ...form, status: Number(form.status) });
      if ('problem' in result) {
        problem = PROBLEMS[result.problem]?.() ?? result.problem;
        return;
      }
      toast.success(draft.id ? m.redirects_saved() : m.redirects_added());
      open = false;
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      saving = false;
    }
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content>
    <form class="flex flex-col gap-6" onsubmit={save}>
      <Dialog.Header>
        <Dialog.Title>{draft.id ? m.redirects_edit() : m.redirects_new()}</Dialog.Title>
        <Dialog.Description>{m.redirects_dialog_description()}</Dialog.Description>
      </Dialog.Header>

      <Field id="redirect-from" label={m.redirects_field_from()}>
        <Input id="redirect-from" bind:value={form.from} placeholder="/old-page" required />
      </Field>

      <Field id="redirect-to" label={m.redirects_field_to()} hint={m.redirects_field_to_hint()}>
        <Input id="redirect-to" bind:value={form.to} placeholder="/new-page" required />
      </Field>

      <Field label={m.redirects_field_status()}>
        <Select.Root
          type="single"
          value={String(form.status)}
          onValueChange={(value) => (form.status = Number(value))}
        >
          <Select.Trigger class="w-full">
            {STATUS_LABELS[form.status]?.() ?? form.status}
          </Select.Trigger>
          <Select.Content>
            {#each statusCodes as code (code)}
              <Select.Item value={String(code)}>{STATUS_LABELS[code]?.() ?? code}</Select.Item>
            {/each}
          </Select.Content>
        </Select.Root>
      </Field>

      <label class="flex items-center gap-3 text-sm">
        <Switch bind:checked={form.active} />
        {m.redirects_field_active()}
      </label>

      {#if problem}
        <p class="text-destructive text-sm" role="alert">{problem}</p>
      {/if}

      <Dialog.Footer>
        <Button type="button" variant="outline" onclick={() => (open = false)}>
          {m.common_cancel()}
        </Button>
        <Button type="submit" disabled={saving}>
          {#if saving}<WakeLoader label={m.common_save()} />{/if}
          {m.common_save()}
        </Button>
      </Dialog.Footer>
    </form>
  </Dialog.Content>
</Dialog.Root>
