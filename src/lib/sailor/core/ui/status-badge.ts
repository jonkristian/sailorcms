import { m } from '$sailor/i18n';

/**
 * Resolve a status value into a translated label, badge classes and a dot style.
 * Unknown statuses fall back to the raw string with a muted style, so custom
 * select-field values (e.g. submissions' `new` / `replied`) still render legibly.
 */
export function getStatusBadge(status: string | undefined | null): {
  label: string;
  /** Background and text colour for a filled badge. */
  classes: string;
  /** Classes for a small status dot. */
  dot: string;
} {
  const value = (status || '').toLowerCase();
  switch (value) {
    // `active` is kept for templates that model status as active / inactive; same live meaning
    case 'published':
    case 'active':
      return {
        label: value === 'active' ? m.status_active() : m.status_published(),
        classes: 'bg-success/15 text-success',
        dot: 'bg-success'
      };
    case 'draft':
      return {
        label: m.status_draft(),
        classes: 'bg-warning/15 text-warning',
        dot: 'border-muted-foreground border-[1.5px]'
      };
    case 'archived':
      return {
        label: m.status_archived(),
        classes: 'bg-muted text-muted-foreground',
        dot: 'bg-muted-foreground/50'
      };
    case 'private':
      return {
        label: m.status_private(),
        classes: 'bg-info/15 text-info',
        dot: 'bg-info'
      };
    default:
      return {
        label: status || '—',
        classes: 'bg-muted text-muted-foreground',
        dot: 'bg-muted-foreground/50'
      };
  }
}
