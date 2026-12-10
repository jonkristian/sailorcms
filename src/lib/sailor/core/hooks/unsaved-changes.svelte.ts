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
import { beforeNavigate } from '$app/navigation';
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

  // In-app navigation asks in the browser's own box: it holds the navigation
  // while it waits, so back, forward and every link go on as they started. One
  // that unloads the page (tab close, refresh, an external or reloading link)
  // is left to the browser's `beforeunload` prompt, so it never asks twice.
  beforeNavigate(({ willUnload, cancel }) => {
    if (willUnload || !hasChanges || !browser) return;
    if (!window.confirm(m.common_unsaved_changes_prompt())) cancel();
  });

  return {
    get hasChanges() {
      return hasChanges;
    }
  };
}
