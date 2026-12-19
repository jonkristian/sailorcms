<!--
  The floating Sailor button on a site and its menu. Shown through ShadowUi,
  so it is built from the admin's own components and styles.
-->
<script lang="ts">
  import emblemSvg from 'sailorcms/assets/emblem.svg?raw';
  import SailLoader from '../harbour/SailLoader.svelte';
  import * as Avatar from 'sailorcms/components/ui/avatar/index.js';
  import { Button } from 'sailorcms/components/ui/button/index.js';
  import { Separator } from 'sailorcms/components/ui/separator/index.js';
  import { Switch } from 'sailorcms/components/ui/switch/index.js';
  import LayoutDashboard from '@lucide/svelte/icons/layout-dashboard';
  import LogOut from '@lucide/svelte/icons/log-out';
  import PencilLine from '@lucide/svelte/icons/pencil-line';
  import UserRound from '@lucide/svelte/icons/user-round';
  import X from '@lucide/svelte/icons/x';
  import { m } from '$sailor/i18n';

  type Props = {
    user: { name: string; email?: string | null; image?: string | null } | null;
    canEdit: boolean;
    editing: boolean;
    registration: boolean;
    ontoggle: () => void;
    onsignout: () => void;
  };

  let { user, canEdit, editing, registration, ontoggle, onsignout }: Props = $props();

  let open = $state(false);
  let container = $state<HTMLElement>();

  const initials = $derived(
    (user?.name ?? '')
      .split(' ')
      .map((part) => part[0])
      .join('')
      .slice(0, 2)
      .toUpperCase()
  );

  // The button grows into the menu: one box, anchored bottom right, eased from
  // the button's circle to the menu's measured size, with the button left in
  // the menu's corner as its close
  let menuHeight = $state(0);
  let hovered = $state(false);

  // A click inside a shadow root reaches the window retargeted to its host
  function closeOutside(event: MouseEvent) {
    if (container && !event.composedPath().includes(container)) open = false;
  }

  const row =
    'hover:bg-accent hover:text-accent-foreground flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm [&_svg]:text-muted-foreground [&_svg]:size-4';
</script>

<svelte:window
  onclick={closeOutside}
  onkeydown={(event) => event.key === 'Escape' && (open = false)}
/>

{#snippet link(href: string, label: string, Icon: typeof LayoutDashboard)}
  <a
    class={row}
    {href}
    data-sveltekit-preload-data="false"
    data-sveltekit-preload-code="false"
    data-sveltekit-reload
  >
    <Icon />
    {label}
  </a>
{/snippet}

<div class="fixed right-6 bottom-6 z-[10000]" bind:this={container}>
  <div
    class={[
      'relative overflow-hidden border shadow-lg transition-[width,height,border-radius,background-color,border-color,box-shadow] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none',
      open
        ? 'bg-popover text-popover-foreground rounded-xl shadow-xl'
        : 'rounded-[1.75rem] border-white/15 bg-[#13283d] hover:shadow-xl'
    ]}
    style:width={open ? '18rem' : '3.5rem'}
    style:height={open ? `${menuHeight}px` : '3.5rem'}
  >
    <div
      class={[
        'absolute right-0 bottom-0 w-72 transition-opacity motion-reduce:transition-none',
        open ? 'opacity-100 delay-100 duration-200' : 'opacity-0 duration-100'
      ]}
      bind:offsetHeight={menuHeight}
      inert={!open}
    >
      {#if user}
        <div class="p-1.5 pb-0">
          <div class="flex items-center gap-3 px-2.5 py-2">
            <Avatar.Root class="size-9">
              {#if user.image}
                <Avatar.Image src={user.image} alt={user.name} />
              {/if}
              <Avatar.Fallback class="bg-primary/15 text-primary-ink text-xs font-medium">
                {initials}
              </Avatar.Fallback>
            </Avatar.Root>
            <div class="min-w-0">
              <p class="truncate text-sm font-medium">{user.name}</p>
              {#if user.email}
                <p class="text-muted-foreground truncate text-xs">{user.email}</p>
              {/if}
            </div>
          </div>

          <Separator class="my-1.5" />

          {#if canEdit}
            <label class={row}>
              <PencilLine />
              <span class="mr-auto">{m.auth_widget_edit_page()}</span>
              <Switch size="sm" checked={editing} onCheckedChange={ontoggle} />
            </label>
          {/if}
          {@render link('/sailor', m.auth_widget_admin_dashboard(), LayoutDashboard)}
          {@render link('/sailor/account', m.auth_widget_edit_profile(), UserRound)}

          <Separator class="mt-1.5" />
        </div>
        <div class="flex h-14 items-center pr-14 pl-1.5">
          <button type="button" class={row} onclick={onsignout}>
            <LogOut />
            {m.auth_widget_signout()}
          </button>
        </div>
      {:else}
        <div class="flex flex-col items-center gap-1.5 px-4 pt-5 pb-2 text-center">
          <div
            class="bg-primary/15 text-primary-ink mb-1.5 grid size-10 place-items-center rounded-full"
          >
            <div class="size-5">{@html emblemSvg}</div>
          </div>
          <p class="text-sm font-medium">{m.auth_widget_welcome()}</p>
          <p class="text-muted-foreground text-hint">{m.auth_widget_signin_subtitle()}</p>
        </div>
        <div class="flex h-14 items-center gap-1.5 pr-14 pl-3">
          <Button href="/sailor/auth/login" size="sm" data-sveltekit-reload>
            {m.auth_widget_signin()}
          </Button>
          {#if registration}
            <Button href="/sailor/auth/signup" size="sm" variant="outline" data-sveltekit-reload>
              {m.auth_widget_create_account()}
            </Button>
          {/if}
        </div>
      {/if}
    </div>

    <button
      type="button"
      class={[
        'absolute right-0 bottom-0 grid size-14 cursor-pointer place-items-center rounded-full transition-colors',
        open ? 'text-muted-foreground hover:text-foreground' : 'text-sidebar-foreground'
      ]}
      aria-label={m.auth_widget_aria()}
      aria-expanded={open}
      onclick={() => (open = !open)}
      onpointerenter={() => (hovered = true)}
      onpointerleave={() => (hovered = false)}
    >
      <!-- The boat and water in the button's own colour; the water rolls on hover -->
      <div
        class={[
          'col-start-1 row-start-1 size-9 transition duration-300',
          open && 'scale-50 rotate-90 opacity-0'
        ]}
        style:--color-primary="currentColor"
      >
        <SailLoader class="size-full" label={null} rolling={hovered && !open} />
      </div>
      <X
        class={[
          'col-start-1 row-start-1 size-5 transition duration-300',
          !open && 'scale-50 -rotate-90 opacity-0'
        ]}
      />
    </button>
  </div>
</div>
