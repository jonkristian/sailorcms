<script lang="ts">
  import SegmentedControl from 'sailorcms/components/sailor/SegmentedControl.svelte';
  import EmptyState from 'sailorcms/components/sailor/EmptyState.svelte';
  import SettingsSection from 'sailorcms/components/sailor/settings/SettingsSection.svelte';
  import { untrack } from 'svelte';
  import { refreshAll } from '$app/navigation';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import * as Select from 'sailorcms/components/ui/select/index.js';
  import * as Dialog from 'sailorcms/components/ui/dialog/index.js';
  import { Badge } from 'sailorcms/components/ui/badge/index.js';
  import { toast } from 'sailorcms/core/ui/toast';
  import Mail from '@lucide/svelte/icons/mail';
  import MailX from '@lucide/svelte/icons/mail-x';
  import Send from '@lucide/svelte/icons/send';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import CircleAlert from '@lucide/svelte/icons/circle-alert';
  import Copy from '@lucide/svelte/icons/copy';
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import DataTable from 'sailorcms/components/sailor/table/DataTable.svelte';
  import Pagination from 'sailorcms/components/sailor/Pagination.svelte';
  import SettingsCard from 'sailorcms/components/sailor/settings/SettingsCard.svelte';
  import SettingRow from 'sailorcms/components/sailor/settings/SettingRow.svelte';
  import SaveBar from 'sailorcms/components/sailor/settings/SaveBar.svelte';
  import { postAction } from 'sailorcms/components/sailor/settings/post-action';
  import { formatRelativeTime, formatTableDate } from 'sailorcms/core/utils/date';
  import { highlightHtmlSync } from 'sailorcms/core/ui/syntax-highlighting';
  import { getUserLocale } from 'sailorcms/core/ui/user-locale';
  import { m } from '$sailor/i18n';
  import { authClient } from 'sailorcms/core/auth';
  import Link from '@lucide/svelte/icons/link';

  let { data } = $props();

  type Form = { driver: string; senderAccountId: string };
  let saved = $state<Form>(
    untrack(() => ({ driver: data.activeDriver, senderAccountId: data.senderAccountId }))
  );
  let form = $state<Form>(untrack(() => ({ ...saved })));
  const dirty = $derived(
    form.driver !== saved.driver || form.senderAccountId !== saved.senderAccountId
  );
  let saving = $state(false);
  let testing = $state(false);
  let selectedEvent = $state<(typeof data.events.items)[number] | null>(null);
  let retrying = $state(false);
  // 'preview' (rendered HTML in sandboxed iframe) | 'source' (raw text/HTML in
  // a <pre>). Defaults to preview when HTML body exists so the admin sees
  // what the recipient saw. Reset on dialog open so prior choice doesn't leak.
  let bodyView = $state<'preview' | 'source'>('preview');

  const eventColumns = [
    { key: 'to_address', label: m.mail_outbox_col_to() },
    { key: 'subject', label: m.mail_outbox_col_subject() },
    { key: 'status', label: m.mail_outbox_col_status(), width: 170 },
    { key: 'created_at', label: m.mail_outbox_col_when(), width: 130 }
  ];

  // The latest failed send, shown at the top to retry
  const failed = $derived(data.events.items.find((event) => event.status === 'failed'));

  // What the environment provides for the chosen way of sending
  const envKeys = $derived(
    form.driver === 'gmail'
      ? ['mail.gmail.client_id', 'mail.gmail.client_secret_set']
      : ['mail.smtp.host', 'mail.smtp.port', 'mail.smtp.from', 'mail.smtp.credentials_set']
  );
  const envLabels: Record<string, string> = {
    'mail.smtp.host': 'host',
    'mail.smtp.port': 'port',
    'mail.smtp.from': 'from',
    'mail.smtp.credentials_set': m.settings_mail_env_credentials_label().toLowerCase(),
    'mail.gmail.client_id': 'client ID',
    'mail.gmail.client_secret_set': m.settings_mail_env_client_secret_label().toLowerCase()
  };
  const envSet = $derived(envKeys.filter((key) => data.envSettings[key]));
  const envMissing = $derived(envKeys.filter((key) => !data.envSettings[key]));

  async function copyMessageId(messageId: string) {
    try {
      await navigator.clipboard.writeText(messageId);
      toast.success(m.mail_outbox_message_id_copied());
    } catch {
      toast.error(m.mail_outbox_message_id_copy_error());
    }
  }

  async function handleRetry(id: string) {
    retrying = true;
    try {
      const result = await postAction('retry', { id });
      if (!result.ok) {
        toast.error(result.error || m.mail_outbox_retry_error());
        return;
      }
      toast.success(m.mail_outbox_retry_success());
      selectedEvent = null;
      await refreshAll();
    } catch {
      toast.error(m.mail_outbox_retry_error());
    } finally {
      retrying = false;
    }
  }

  const candidates = $derived(data.candidatesByDriver[form.driver] ?? []);
  const driverNeedsAccount = $derived(form.driver in data.candidatesByDriver);
  const selectedCandidateLabel = $derived(
    candidates.find((c) => c.id === form.senderAccountId)?.userLabel ??
      m.settings_mail_sender_auto()
  );

  const requirement = $derived(data.requirementByDriver[form.driver]);
  const providerName = $derived(
    requirement
      ? requirement.providerId.charAt(0).toUpperCase() + requirement.providerId.slice(1)
      : ''
  );
  let connecting = $state(false);

  // Links the signed-in admin's own account with the driver's scope, so the
  // sender can be set up here without a trip to the account page.
  async function connect() {
    if (!requirement) return;
    connecting = true;
    try {
      await authClient.linkSocial({
        provider: requirement.providerId,
        scopes: [requirement.scope],
        callbackURL: '/sailor/settings/mail'
      });
    } catch {
      toast.error(m.account_mail_connect_error());
      connecting = false;
    }
  }

  async function save() {
    saving = true;
    try {
      const result = await postAction('save', {
        driver: form.driver,
        sender_account_id: driverNeedsAccount ? form.senderAccountId : ''
      });
      if (!result.ok) {
        toast.error(result.error || m.settings_mail_save_error());
        return;
      }
      saved = { ...form };
      toast.success(m.settings_mail_save_success());
      await refreshAll();
    } catch {
      toast.error(m.settings_mail_save_error());
    } finally {
      saving = false;
    }
  }

  async function handleTest() {
    testing = true;
    try {
      const result = await postAction('test');
      if (result.ok) toast.success(m.settings_mail_test_success());
      else toast.error(result.error || m.account_mail_test_error_generic());
    } catch {
      toast.error(m.account_mail_test_error_generic());
    } finally {
      testing = false;
    }
  }
</script>

<svelte:head>
  <title>{m.settings_mail_page_title()} - Sailor CMS</title>
</svelte:head>

<Header title={m.settings_nav_mail_label()} description={m.settings_mail_page_description()} />

<div class="flex flex-col gap-8">
  {#if failed}
    <div class="bg-destructive/10 flex items-start gap-3 rounded-xl p-4">
      <MailX class="text-destructive mt-0.5 size-5 shrink-0" />
      <div class="min-w-0 flex-1">
        <p class="font-semibold">
          {m.settings_mail_failed_banner({ subject: failed.subject, to: failed.to_address })}
        </p>
        {#if failed.error_message}
          <p class="text-muted-foreground text-sm break-words">{failed.error_message}</p>
        {/if}
      </div>
      <Button size="sm" onclick={() => handleRetry(failed.id)} disabled={retrying}>
        <RotateCcw />{retrying ? m.mail_outbox_retrying() : m.mail_outbox_retry()}
      </Button>
    </div>
  {/if}

  <SettingsCard>
    <SettingRow label={m.settings_mail_driver_label()} hint={m.settings_mail_driver_hint()}>
      {#if data.driverNames.length <= 3}
        <SegmentedControl
          options={data.driverNames.map((name: string) => ({
            value: name,
            label: name === 'smtp' ? 'SMTP' : name.charAt(0).toUpperCase() + name.slice(1)
          }))}
          value={form.driver}
          onChange={(next) => (form.driver = next)}
          label={m.settings_mail_driver_label()}
        />
      {:else}
        <Select.Root
          type="single"
          value={form.driver}
          onValueChange={(v) => (form.driver = v ?? form.driver)}
        >
          <Select.Trigger class="w-full">{form.driver}</Select.Trigger>
          <Select.Content>
            {#each data.driverNames as name (name)}
              <Select.Item value={name}>{name}</Select.Item>
            {/each}
          </Select.Content>
        </Select.Root>
      {/if}
      <p class="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
        {#if envSet.length}
          <span class="flex items-center gap-1.5">
            <CircleCheck class="text-success size-3.5" />
            {m.settings_mail_env_set({ list: envSet.map((key) => envLabels[key]).join(', ') })}
          </span>
        {/if}
        {#if envMissing.length}
          <span class="text-destructive flex items-center gap-1.5">
            <CircleAlert class="size-3.5" />
            {m.settings_mail_env_missing({
              list: envMissing.map((key) => envLabels[key]).join(', ')
            })}
          </span>
        {/if}
      </p>
    </SettingRow>

    {#if driverNeedsAccount}
      <SettingRow label={m.settings_mail_sender_label()} hint={m.settings_mail_sender_hint()}>
        {#if candidates.length === 0}
          <p class="text-muted-foreground text-sm">{m.settings_mail_sender_none()}</p>
        {:else}
          <Select.Root
            type="single"
            value={form.senderAccountId}
            onValueChange={(v) => (form.senderAccountId = v ?? '')}
          >
            <Select.Trigger class="w-full">{selectedCandidateLabel}</Select.Trigger>
            <Select.Content>
              <Select.Item value="">{m.settings_mail_sender_auto()}</Select.Item>
              {#each candidates as cand (cand.id)}
                <Select.Item value={cand.id}>{cand.userLabel}</Select.Item>
              {/each}
            </Select.Content>
          </Select.Root>
        {/if}
        <Button variant="outline" class="self-start" onclick={connect} disabled={connecting}>
          <Link />{m.account_mail_connect_cta({ provider: providerName })}
        </Button>
      </SettingRow>
    {/if}

    <SettingRow label={m.settings_mail_test_label()} hint={m.settings_mail_test_hint()}>
      <Button
        variant="outline"
        class="self-start"
        onclick={handleTest}
        disabled={testing || dirty || !data.mailConfigured}
      >
        <Send />{testing ? m.account_mail_test_sending() : m.settings_mail_test_button()}
      </Button>
    </SettingRow>
  </SettingsCard>

  <SettingsSection
    title={m.settings_mail_events_title()}
    meta={data.failedCount
      ? m.settings_mail_events_failed_count({ count: data.failedCount })
      : data.events.items.length
        ? m.settings_mail_events_healthy()
        : ''}
  >
    {#if data.events.items.length === 0}
      <EmptyState text={m.mail_outbox_empty()} />
    {:else}
      <DataTable
        items={data.events.items}
        columns={eventColumns}
        onRowClick={(item) => (selectedEvent = item)}
      >
        {#snippet cellRenderer(item: (typeof data.events.items)[number], column: { key: string })}
          {#if column.key === 'status'}
            <span
              class={[
                'flex items-center gap-1.5 text-sm',
                item.status !== 'sent' && 'text-destructive'
              ]}
            >
              <span
                class={[
                  'size-2 shrink-0 rounded-full',
                  item.status === 'sent' ? 'bg-success' : 'bg-destructive'
                ]}
              ></span>
              {item.status === 'sent'
                ? m.mail_outbox_status_sent()
                : (item.attempts ?? 1) > 1
                  ? m.settings_mail_failed_tries({ count: item.attempts ?? 1 })
                  : m.mail_outbox_status_failed()}
            </span>
          {:else if column.key === 'to_address'}
            <span class="block truncate font-medium" title={item.to_address}>
              {item.to_address}
            </span>
          {:else if column.key === 'subject'}
            <span class="block truncate" title={item.subject}>{item.subject}</span>
          {:else if column.key === 'created_at'}
            <span class="text-muted-foreground text-sm">
              {formatRelativeTime(item.created_at as any, getUserLocale())}
            </span>
          {/if}
        {/snippet}
        {#snippet footer()}
          <Pagination
            class=""
            page={data.events.page}
            pageSize={data.events.pageSize}
            totalItems={data.events.total}
            totalPages={Math.max(1, Math.ceil(data.events.total / data.events.pageSize))}
            hasNextPage={data.events.page * data.events.pageSize < data.events.total}
            hasPreviousPage={data.events.page > 1}
            useUrlNavigation
            showTotalItems
            showPageSizeSelector
          />
        {/snippet}
      </DataTable>
    {/if}
  </SettingsSection>
</div>

<SaveBar {dirty} {saving} onSave={save} onDiscard={() => (form = { ...saved })} />

<Dialog.Root
  open={selectedEvent !== null}
  onOpenChange={(o) => {
    if (!o) {
      selectedEvent = null;
      bodyView = 'preview';
    }
  }}
>
  <Dialog.Content class="sm:max-w-4xl">
    {#if selectedEvent}
      {@const event = selectedEvent}
      <Dialog.Header>
        <Dialog.Title class="flex items-center gap-2">
          <Mail class="h-5 w-5" />
          {event.subject}
        </Dialog.Title>
        <Dialog.Description>
          {event.to_address} · {event.driver} · {formatTableDate(
            event.created_at as any,
            getUserLocale()
          )}
        </Dialog.Description>
      </Dialog.Header>

      <div class="flex flex-col gap-4 py-2">
        <div class="flex flex-wrap items-center gap-2 text-xs">
          <Badge variant={event.status === 'sent' ? 'secondary' : 'destructive'} class="capitalize">
            {event.status}
          </Badge>
          {#if (event.attempts ?? 1) > 1}
            <span class="text-muted-foreground">
              {m.mail_outbox_attempts({ count: event.attempts ?? 1 })} ·
              {m.mail_outbox_last_try({
                when: formatTableDate(event.updated_at as any, getUserLocale())
              })}
            </span>
          {/if}
          {#if event.message_id}
            <!--
              Grouped with status / attempts as one left-aligned metadata
              strip — symmetric right-alignment looked off when the attempts
              text was absent. Buttonified so the admin can copy the ID for
              cross-referencing with the SMTP/Gmail logs.
            -->
            <button
              type="button"
              class="text-muted-foreground hover:text-foreground inline-flex h-5 items-center gap-1.5 leading-none transition-colors"
              onclick={() => copyMessageId(event.message_id!)}
              title={m.mail_outbox_message_id_copy_hint()}
            >
              <span>{m.mail_outbox_message_id_label()}</span>
              <span>{event.message_id}</span>
              <Copy class="h-3 w-3 opacity-60" />
            </button>
          {/if}
        </div>

        {#if event.status === 'failed' && event.error_message}
          <div class="flex flex-col gap-1">
            <p class="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              {m.mail_outbox_error_label()}
            </p>
            <p
              class="border-destructive/40 bg-destructive/10 text-destructive rounded-md border p-2 text-xs"
            >
              {event.error_message}
            </p>
          </div>
        {/if}

        {#if event.body_text || event.body_html}
          <div class="flex flex-col gap-2">
            <div class="flex items-center justify-between">
              <p class="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                {m.mail_outbox_body_label()}
              </p>
              {#if event.body_html}
                <!--
                  Preview / Source toggle only when HTML is present. Plain-text
                  emails skip the toggle since there's nothing to render
                  differently from source.
                -->
                <SegmentedControl
                  size="sm"
                  options={[
                    { value: 'preview', label: m.mail_outbox_body_preview() },
                    { value: 'source', label: m.mail_outbox_body_source() }
                  ]}
                  value={bodyView}
                  onChange={(next) => (bodyView = next)}
                  label={m.mail_outbox_body_preview()}
                />
              {/if}
            </div>

            {#if event.body_html && bodyView === 'preview'}
              <!--
                Sandboxed iframe — no `allow-scripts`, no `allow-same-origin`,
                no `allow-top-navigation`. Template HTML can't read parent state,
                can't execute JS, can't redirect the admin. Defense in depth
                even though templates are sailor-controlled.
              -->
              <!--
                Height scales with viewport so desktop gets a generous preview
                while small screens / short windows still fit the dialog frame.
                Floor at 24rem keeps it readable; the body cap stays at 60vh so
                the dialog never out-grows the viewport.
              -->
              <iframe
                title={event.subject}
                srcdoc={event.body_html}
                sandbox=""
                class="bg-background h-[60vh] min-h-96 w-full rounded-md border"
              ></iframe>
            {:else if event.body_html && bodyView === 'source'}
              <!--
                Source view: highlight.js xml grammar over the stored HTML. No
                explicit background — sailor.css forces `.hljs` transparent so
                the dialog's popover background shows through (same look as
                PayloadPreview). Bordered + rounded container matches the
                iframe envelope for a clean Preview/Source toggle.
              -->
              <pre
                class="h-[60vh] min-h-96 overflow-auto rounded-md border p-2 text-xs whitespace-pre-wrap"><code
                  class="hljs language-xml">{@html highlightHtmlSync(event.body_html)}</code
                ></pre>
            {:else}
              <pre
                class="h-[60vh] min-h-96 overflow-auto rounded-md border p-2 text-xs whitespace-pre-wrap">{event.body_text ||
                  event.body_html}</pre>
            {/if}
          </div>
        {/if}
      </div>

      <Dialog.Footer>
        <Button variant="outline" onclick={() => (selectedEvent = null)}>{m.common_close()}</Button>
        {#if event.status === 'failed'}
          <Button onclick={() => handleRetry(event.id)} disabled={retrying}>
            <RotateCcw class="h-4 w-4" />
            {retrying ? m.mail_outbox_retrying() : m.mail_outbox_retry()}
          </Button>
        {/if}
      </Dialog.Footer>
    {/if}
  </Dialog.Content>
</Dialog.Root>
