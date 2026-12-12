/**
 * The look of shadcn's Input and Select trigger, for controls we build ourselves (popover
 * triggers, pickers), so every field box matches: fill, border, radius, focus ring,
 * invalid and disabled states.
 */
export const fieldBox =
  'border-input bg-input-bg rounded-lg border transition-colors outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-3 aria-invalid:border-destructive aria-invalid:ring-destructive/20 aria-invalid:ring-3 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 disabled:cursor-not-allowed disabled:opacity-50';

/** A field box laid out like the Select trigger: value, then a chevron. */
export const selectTrigger = `${fieldBox} flex h-9 items-center gap-1.5 pr-2 pl-2.5 text-sm`;

/**
 * For an outline `Button` that opens a list like a select: the Select trigger's fill,
 * border and padding over the button's own, dark mode included.
 */
export const selectButton =
  'border-input bg-input-bg hover:bg-input-bg aria-expanded:bg-input-bg dark:border-input dark:bg-input-bg dark:hover:bg-input-bg h-9 justify-between gap-1.5 pr-2 pl-2.5 font-normal';
