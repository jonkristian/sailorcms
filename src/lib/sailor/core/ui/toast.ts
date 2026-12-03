import { toast as sonnerToast } from 'svelte-sonner';

type AnyToastOptions = Parameters<typeof sonnerToast>[1];

/** How long a toast stays: errors long enough to read, the rest briefly. */
const BRIEF = 3000;
const LONG = 6000;

function baseToast(message: string, options: AnyToastOptions = {}) {
  return sonnerToast(message, { duration: options.duration ?? BRIEF, ...options });
}

baseToast.success = (message: string, options: AnyToastOptions = {}) =>
  sonnerToast.success(message, { duration: options.duration ?? BRIEF, ...options });

baseToast.info = (message: string, options: AnyToastOptions = {}) =>
  sonnerToast.info(message, { duration: options.duration ?? BRIEF, ...options });

baseToast.warning = (message: string, options: AnyToastOptions = {}) =>
  sonnerToast.warning(message, { duration: options.duration ?? LONG, ...options });

baseToast.error = (message: string, options: AnyToastOptions = {}) =>
  sonnerToast.error(message, { duration: options.duration ?? LONG, ...options });

baseToast.dismiss = (id?: number | string) => sonnerToast.dismiss(id);

/** Sonner's toast with Sailor's durations; only these calls exist. */
export const toast = baseToast as {
  (message: string, options?: AnyToastOptions): number | string;
  success: (message: string, options?: AnyToastOptions) => number | string;
  info: (message: string, options?: AnyToastOptions) => number | string;
  warning: (message: string, options?: AnyToastOptions) => number | string;
  error: (message: string, options?: AnyToastOptions) => number | string;
  dismiss: (id?: number | string) => void;
};

type ToastableResult = { success: boolean; message?: string; error?: string };

/**
 * Standard remote-result handler. Toasts `result.message` on success
 * (falling back to `successFn()`) and `result.error` on failure
 * (falling back to `failFn()`). Returns true on success so the caller
 * can branch with `if (toastResult(...))`.
 */
export function toastResult(
  result: ToastableResult,
  successFn: () => string,
  failFn: () => string,
  options?: AnyToastOptions
): boolean {
  if (result.success) {
    toast.success(result.message || successFn(), options);
    return true;
  }
  toast.error(result.error || failFn(), options);
  return false;
}

/**
 * Permission-gate guard. Toasts the message and returns false when
 * `allowed` is false; otherwise returns true. Lets callers write
 * `if (!requirePermission(canX, m.toast_perm_X)) return;`.
 */
export function requirePermission(allowed: boolean, message: () => string): boolean {
  if (!allowed) {
    toast.error(message());
    return false;
  }
  return true;
}
