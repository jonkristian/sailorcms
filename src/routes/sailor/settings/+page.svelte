<script lang="ts">
  import { confirm } from 'sailorcms/core/ui/confirm.svelte';
  import { untrack } from 'svelte';
  import { refreshAll } from '$app/navigation';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import { m } from '$sailor/i18n';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { Input } from 'sailorcms/components/ui/input/index.js';
  import { Textarea } from 'sailorcms/components/ui/textarea/index.js';
  import { Switch } from 'sailorcms/components/ui/switch/index.js';
  import Header from 'sailorcms/components/sailor/Header.svelte';
  import LocaleField from 'sailorcms/components/sailor/fields/LocaleField.svelte';
  import SettingsCard from 'sailorcms/components/sailor/settings/SettingsCard.svelte';
  import SettingRow from 'sailorcms/components/sailor/settings/SettingRow.svelte';
  import SaveBar from 'sailorcms/components/sailor/settings/SaveBar.svelte';
  import { postAction } from 'sailorcms/components/sailor/settings/post-action';
  import { toast } from 'sailorcms/core/ui/toast';
  import type { PageData } from './$types';

  const { data }: { data: PageData } = $props();

  type Values = PageData['settings'];
  let saved = $state<Values>(untrack(() => ({ ...data.settings })));
  let values = $state<Values>(untrack(() => ({ ...data.settings })));
  const dirty = $derived(
    (Object.keys(values) as (keyof Values)[]).some((key) => values[key] !== saved[key])
  );
  const readonly = $derived(!data.permissions.canUpdate);

  let saving = $state(false);
  let purging = $state(false);

  async function save() {
    saving = true;
    try {
      const result = await postAction('save', {
        siteName: values.siteName,
        siteUrl: values.siteUrl,
        siteDescription: values.siteDescription,
        siteLang: values.siteLang ?? '',
        ...(values.allowRegistration ? { allowRegistration: 'on' } : {})
      });
      if (result.ok) {
        saved = { ...values };
        toast.success(m.toast_site_settings_saved());
        await refreshAll();
      } else {
        toast.error(result.error || m.toast_save_site_settings_failed());
      }
    } catch {
      toast.error(m.toast_save_site_settings_failed());
    } finally {
      saving = false;
    }
  }

  async function purge() {
    const ok = await confirm({
      title: m.settings_purge_button(),
      body: m.settings_purge_confirm(),
      confirmLabel: m.settings_purge_button()
    });
    if (!ok) return;
    purging = true;
    try {
      const result = await postAction('purge');
      if (result.ok) {
        toast.success(m.toast_settings_purged());
        await refreshAll();
      } else {
        toast.error(m.toast_purge_settings_failed());
      }
    } catch {
      toast.error(m.toast_purge_settings_failed());
    } finally {
      purging = false;
    }
  }
</script>

<svelte:head>
  <title>{m.settings_page_title()} - Sailor CMS</title>
</svelte:head>

<Header title={m.settings_nav_settings_label()} description={m.settings_page_description()} />

<div class="flex flex-col gap-8">
  <SettingsCard>
    <SettingRow
      id="siteName"
      label={m.settings_field_site_name()}
      hint={m.settings_field_site_name_help()}
    >
      <Input id="siteName" bind:value={values.siteName} required disabled={readonly} />
    </SettingRow>
    <SettingRow
      id="siteUrl"
      label={m.settings_field_site_url()}
      hint={m.settings_field_site_url_help()}
    >
      <Input id="siteUrl" type="url" bind:value={values.siteUrl} disabled={readonly} />
    </SettingRow>
    <SettingRow
      id="siteDescription"
      label={m.settings_field_site_description()}
      hint={m.settings_field_site_description_help()}
    >
      <Textarea
        id="siteDescription"
        bind:value={values.siteDescription}
        rows={3}
        disabled={readonly}
      />
    </SettingRow>
    <SettingRow
      id="siteLang"
      label={m.settings_field_site_lang()}
      hint={m.settings_field_site_lang_help()}
    >
      <LocaleField
        id="siteLang"
        value={values.siteLang}
        onChange={(next) => (values.siteLang = next)}
        contentLocales={data.contentLocales ?? []}
        disabled={readonly}
      />
    </SettingRow>
    <SettingRow
      id="allowRegistration"
      label={m.settings_field_user_registration()}
      hint={m.settings_user_registration_help()}
    >
      <Switch id="allowRegistration" bind:checked={values.allowRegistration} disabled={readonly} />
    </SettingRow>
  </SettingsCard>

  {#if !readonly}
    <SettingsCard title={m.settings_management_title()} danger>
      <SettingRow label={m.settings_purge_title()} hint={m.settings_purge_description()}>
        <Button variant="destructive" class="self-start" onclick={purge} disabled={purging}>
          <RotateCcw />{purging ? m.settings_purging() : m.settings_purge_button()}
        </Button>
      </SettingRow>
    </SettingsCard>
  {/if}
</div>

<SaveBar {dirty} {saving} onSave={save} onDiscard={() => (values = { ...saved })} />
