/** Classes for a button in a `FloatingBar`. */
export function barButton(kind: 'plain' | 'primary' | 'danger' = 'plain') {
  return [
    'flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-semibold whitespace-nowrap disabled:opacity-50 [&_svg]:size-4',
    kind === 'primary'
      ? 'bg-primary text-primary-foreground hover:bg-primary/90'
      : 'hover:bg-sidebar-accent',
    kind === 'danger' && 'text-sidebar-destructive'
  ];
}
