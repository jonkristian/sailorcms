import { toast } from 'sailorcms/core/ui/toast';
import { m } from '$sailor/i18n';

/**
 * Classes for a user role badge: the accent for `admin`, which can do
 * everything, and quiet for every other role, seeded or custom.
 */
export const getRoleColor = (role: string) =>
  role === 'admin' ? 'bg-primary/10 text-primary-ink' : 'bg-muted text-muted-foreground';

/**
 * Copy user ID to clipboard with toast feedback
 */
export async function copyUserId(userId: string) {
  if (userId) {
    try {
      await navigator.clipboard.writeText(userId);
      toast.success(m.toast_user_id_copied());
    } catch {
      toast.error(m.toast_user_id_copy_failed());
    }
  }
}

/**
 * Shorten a user ID for display purposes
 */
export function shortenUserId(userId: string) {
  if (!userId) return 'N/A';
  if (userId.length <= 12) return userId;
  return `${userId.slice(0, 8)}...${userId.slice(-4)}`;
}
