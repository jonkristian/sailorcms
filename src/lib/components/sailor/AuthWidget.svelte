<script lang="ts">
  import { page } from '$app/state';
  import { refreshAll } from '$app/navigation';
  import { authClient } from 'sailorcms/core/auth';
  import { onMount } from 'svelte';
  import { getEditAccess, setEditMode } from 'sailorcms/remote/edit.remote';
  import { EDIT_COOKIE } from 'sailorcms/core/edit/edit-ref';
  import ShadowUi from './on-page/ShadowUi.svelte';
  import SiteWidget from './on-page/SiteWidget.svelte';

  type Props = {
    loggedInOnly?: boolean;
  };

  let { loggedInOnly = false }: Props = $props();

  const user = $derived(page.data.user);
  const siteSettings = $derived(page.data.siteSettings);
  let canEdit = $state(false);
  let editing = $state(false);

  onMount(async () => {
    editing = document.cookie.split('; ').includes(`${EDIT_COOKIE}=1`);
    if (!user) return;
    canEdit = (await getEditAccess()).canEdit;
  });

  async function toggleEditing() {
    const next = !editing;
    const result = await setEditMode({ on: next });
    if (!result.success) return;
    editing = next;
    await refreshAll();
  }

  async function signOut() {
    if (editing) await setEditMode({ on: false });
    editing = false;
    await authClient.signOut();
    await refreshAll();
  }
</script>

{#if user && editing}
  {#await import('./on-page/EditRuntime.svelte') then { default: EditRuntime }}
    <EditRuntime />
  {/await}
{/if}

{#if !loggedInOnly || user}
  <ShadowUi
    component={SiteWidget}
    props={{
      user: user ?? null,
      canEdit,
      editing,
      registration: siteSettings?.registrationEnabled !== false,
      ontoggle: toggleEditing,
      onsignout: signOut
    }}
  />
{/if}
