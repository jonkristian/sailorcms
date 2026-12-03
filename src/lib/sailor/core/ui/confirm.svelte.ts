/**
 * Ask before an action, in the app's own dialog rather than the browser's:
 *
 * ```ts
 * if (!(await confirm({ title, body, confirmLabel, destructive: true }))) return;
 * ```
 *
 * One request at a time; the dialog is `ConfirmHost`, mounted once in the
 * admin layout. A new request answers a pending one with `false`.
 */

export type ConfirmRequest = {
  title: string;
  description?: string;
  body?: string;
  confirmLabel?: string;
  destructive?: boolean;
};

type Pending = ConfirmRequest & { answer: (ok: boolean) => void };

export const confirmState = $state<{ current: Pending | null }>({ current: null });

export function confirm(request: ConfirmRequest): Promise<boolean> {
  confirmState.current?.answer(false);
  return new Promise((resolve) => {
    const pending: Pending = {
      ...request,
      answer: (ok) => {
        if (confirmState.current === pending) confirmState.current = null;
        resolve(ok);
      }
    };
    confirmState.current = pending;
  });
}
