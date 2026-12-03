/**
 * Hook for managing unsaved changes detection and exit warnings.
 *
 * Pass a getter that reflects the dirty state — the hook reads it reactively,
 * so callers don't need their own `$effect` to mirror state into a setter.
 *
 * ```ts
 * const unsaved = useUnsavedChanges(
 *   () => Object.keys(userChanges).length > 0 || blocksChanged
 * );
 * // After a successful save, just clear your own state — `userChanges = {}`
 * // — and `hasChanges` will go back to false on next read.
 * ```
 */

import { browser } from '$app/env';
import { beforeNavigate, goto } from '$app/navigation';
import { confirm } from 'sailorcms/core/ui/confirm.svelte';
import { m } from '$sailor/i18n';

export function useUnsavedChanges(isDirty: () => boolean = () => false) {
  const hasChanges = $derived(isDirty());

  $effect(() => {
    if (!browser) return;
    const handler = (e: BeforeUnloadEvent) => {
      if (hasChanges) {
        e.preventDefault();
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  });

  // Skip `leave` here: tab close, refresh and external nav get the browser's
  // own prompt via `beforeunload`, so confirming here too would ask twice.
  // In-app navigation is held, asked about, and resumed if the user leaves.
  let leaving = false;
  beforeNavigate(({ type, cancel, to }) => {
    if (type === 'leave' || leaving || !hasChanges || !browser || !to) return;
    cancel();
    void confirm({
      title: m.common_unsaved_changes_prompt(),
      confirmLabel: m.common_leave_page(),
      destructive: true
    }).then(async (ok) => {
      if (!ok) return;
      leaving = true;
      try {
        await goto(to.url);
      } finally {
        leaving = false;
      }
    });
  });

  return {
    get hasChanges() {
      return hasChanges;
    }
  };
}
