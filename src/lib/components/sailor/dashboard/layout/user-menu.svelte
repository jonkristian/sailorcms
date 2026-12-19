<script lang="ts">
  import * as DropdownMenu from 'sailorcms/components/ui/dropdown-menu/index.js';
  import { authClient } from 'sailorcms/core/auth';
  import { goto } from '$app/navigation';
  import { toggleMode } from 'mode-watcher';
  import UserIcon from '@lucide/svelte/icons/user';
  import LogOut from '@lucide/svelte/icons/log-out';
  import SunMoon from '@lucide/svelte/icons/sun-moon';
  import Globe from '@lucide/svelte/icons/globe';
  import Rows3 from '@lucide/svelte/icons/rows-3';
  import Keyboard from '@lucide/svelte/icons/keyboard';
  import { shortcutsDialog } from 'sailorcms/core/ui/shortcuts.svelte';
  import { sailorVersion } from 'sailorcms/core/ui/version';
  import { m } from '$sailor/i18n';
  import { adminLocaleOptions, currentAdminLocale, changeAdminLocale } from '../../admin-locale';
  import RailButton from './rail-button.svelte';
  import UserAvatar from '../../UserAvatar.svelte';
  import { isCompact, setEditorLayout } from '../../editor/editor-layout.svelte';
  import { keyLabel } from 'sailorcms/core/ui/keys';

  let {
    user,
    side = 'right'
  }: {
    user: { name: string; email?: string; image?: string | null };
    side?: 'right' | 'bottom';
  } = $props();

  async function signOut() {
    await authClient.signOut();
    goto('/sailor/auth/login');
  }
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger>
    {#snippet child({ props })}
      <RailButton label={user.name} tooltip={false} {...props}>
        <!-- A mark on the avatar while compact is on, so a denser admin has a visible
             reason, and the menu it's switched in is right here -->
        <span class="relative flex">
          <UserAvatar name={user.name} image={user.image} highlight />
          {#if isCompact()}
            <span
              class="bg-primary text-primary-foreground ring-sidebar absolute -right-1 -bottom-1 flex size-4 items-center justify-center rounded-full ring-2"
              title={m.editor_compact()}
            >
              <Rows3 class="size-2.5" />
            </span>
          {/if}
        </span>
      </RailButton>
    {/snippet}
  </DropdownMenu.Trigger>
  <DropdownMenu.Content {side} align="end" sideOffset={8} class="w-60">
    <DropdownMenu.Label class="flex flex-col font-normal">
      <span class="flex items-baseline gap-2">
        <span class="min-w-0 flex-1 truncate font-semibold">{user.name}</span>
        {#if sailorVersion}
          <span class="text-muted-foreground shrink-0 text-xs">
            {m.help_version({ version: sailorVersion })}
          </span>
        {/if}
      </span>
      {#if user.email}<span class="text-muted-foreground truncate text-xs">{user.email}</span>{/if}
    </DropdownMenu.Label>
    <DropdownMenu.Separator />
    <DropdownMenu.Item onSelect={() => goto('/sailor/account')}>
      <UserIcon />{m.nav_user_account()}
    </DropdownMenu.Item>
    <DropdownMenu.Item onSelect={toggleMode}><SunMoon />{m.theme_toggle()}</DropdownMenu.Item>
    <DropdownMenu.CheckboxItem
      checked={isCompact()}
      onCheckedChange={(on) => setEditorLayout(on ? 'compact' : 'comfortable')}
    >
      <Rows3 />{m.editor_compact()}
      <DropdownMenu.Shortcut>{keyLabel('Ctrl .')}</DropdownMenu.Shortcut>
    </DropdownMenu.CheckboxItem>
    <DropdownMenu.Item onSelect={() => (shortcutsDialog.open = true)}>
      <Keyboard />{m.shortcuts_title()}
      <DropdownMenu.Shortcut>?</DropdownMenu.Shortcut>
    </DropdownMenu.Item>
    <DropdownMenu.Sub>
      <DropdownMenu.SubTrigger><Globe />{m.locale_switcher_label()}</DropdownMenu.SubTrigger>
      <DropdownMenu.SubContent>
        <DropdownMenu.RadioGroup value={currentAdminLocale()} onValueChange={changeAdminLocale}>
          {#each adminLocaleOptions() as option (option.value)}
            <DropdownMenu.RadioItem value={option.value}>{option.label}</DropdownMenu.RadioItem>
          {/each}
        </DropdownMenu.RadioGroup>
      </DropdownMenu.SubContent>
    </DropdownMenu.Sub>
    <DropdownMenu.Separator />
    <DropdownMenu.Item onSelect={signOut}><LogOut />{m.nav_user_logout()}</DropdownMenu.Item>
  </DropdownMenu.Content>
</DropdownMenu.Root>
