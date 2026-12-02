import type { Component } from 'svelte';
import Compass from '@lucide/svelte/icons/compass';
import Files from '@lucide/svelte/icons/files';
import Anchor from '@lucide/svelte/icons/anchor';
import ImageIcon from '@lucide/svelte/icons/image';
import Users from '@lucide/svelte/icons/users';
import Trash2 from '@lucide/svelte/icons/trash-2';
import Settings2 from '@lucide/svelte/icons/settings-2';
import CircleHelp from '@lucide/svelte/icons/circle-help';
import FileText from '@lucide/svelte/icons/file-text';
import { getLucideIcon } from 'sailorcms/core/ui/lucide-icon';
import type { AdminAlert } from 'sailorcms/core/admin/alerts';
import { m } from '$sailor/i18n';

export type NavLink = {
  key: string;
  label: string;
  href: string;
  icon: Component;
  /** Collections and globals: the entries listed under this section. */
  children?: NavLink[];
};

type NavEntity = { id: string; slug: string; name_plural: string; icon?: string | null };

export type AdminNavData = {
  collections: NavEntity[];
  globals: NavEntity[];
  canViewSettings: boolean;
  canViewUsers: boolean;
  canViewFiles: boolean;
  canViewRecovery: boolean;
  alerts: AdminAlert[];
};

const entityLinks = (items: NavEntity[], base: string): NavLink[] =>
  items.map((item) => ({
    key: item.id,
    label: item.name_plural,
    href: `${base}/${item.slug}`,
    icon: getLucideIcon(item.icon ?? undefined) ?? FileText
  }));

/**
 * The admin's navigation, built once from the user's permissions and shared by the
 * desktop rail and the mobile menu. Call inside a `$derived` so labels follow the locale.
 */
export function buildAdminNav(data: AdminNavData): { main: NavLink[]; system: NavLink[] } {
  const collections = entityLinks(data.collections, '/sailor/collections');
  const globals = entityLinks(data.globals, '/sailor/globals');

  const main: NavLink[] = [{ key: 'dashboard', label: m.nav_dashboard(), href: '/sailor', icon: Compass }];
  // Core screens come first; sections with their own heading (collections, globals) follow
  if (data.canViewFiles) {
    main.push({ key: 'media', label: m.nav_media_library(), href: '/sailor/media', icon: ImageIcon });
  }
  if (collections.length) {
    main.push({ key: 'collections', label: m.nav_collections(), href: collections[0].href, icon: Files, children: collections });
  }
  if (globals.length) {
    main.push({ key: 'globals', label: m.nav_globals(), href: '/sailor/globals', icon: Anchor, children: globals });
  }

  const system: NavLink[] = [];
  if (data.canViewUsers) system.push({ key: 'users', label: m.nav_users(), href: '/sailor/users', icon: Users });
  if (data.canViewRecovery) system.push({ key: 'recovery', label: m.nav_recovery(), href: '/sailor/recovery', icon: Trash2 });
  if (data.canViewSettings) system.push({ key: 'settings', label: m.nav_settings(), href: '/sailor/settings', icon: Settings2 });
  system.push({ key: 'help', label: m.nav_get_help(), href: '/sailor/help', icon: CircleHelp });

  return { main, system };
}

/** Whether a nav link is the current section. The dashboard only matches exactly. */
export function isActiveLink(link: NavLink, pathname: string): boolean {
  if (link.children?.length) return link.children.some((child) => isActiveLink(child, pathname)) || pathname === link.href;
  if (link.href === '/sailor') return pathname === '/sailor';
  return pathname === link.href || pathname.startsWith(link.href + '/');
}
