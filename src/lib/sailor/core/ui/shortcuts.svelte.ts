/** A key or keys (alternatives, e.g. 'J' and 'K') and what they do. */
export interface Shortcut {
  keys: string[];
  label: string;
}

/** Shortcuts under one heading; sections with the same heading list together. */
export interface ShortcutSection {
  title: string;
  shortcuts: Shortcut[];
}

interface Provider {
  id: string;
  section: () => ShortcutSection;
}

// What's on screen lists its shortcuts while it's mounted, through a getter so they stay
// current. Many instances of one component share an id and list once.
let providers = $state.raw<Provider[]>([]);

/** Open state of the shortcuts dialog, so a key, a menu or a command can open it. */
export const shortcutsDialog = $state({ open: false });

/** List these shortcuts while the caller is mounted; returns the cleanup for unmount. */
export function provideShortcuts(id: string, section: () => ShortcutSection) {
  const entry: Provider = { id, section };
  providers = [...providers, entry];
  return () => {
    providers = providers.filter((each) => each !== entry);
  };
}

/** The shortcuts on screen now: one entry per id, merged under their headings in order. */
export function shortcutSections(): ShortcutSection[] {
  const seen = new Set<string>();
  const sections: ShortcutSection[] = [];
  for (const provider of providers) {
    if (seen.has(provider.id)) continue;
    seen.add(provider.id);
    const { title, shortcuts } = provider.section();
    if (!shortcuts.length) continue;
    const same = sections.find((section) => section.title === title);
    if (same) same.shortcuts.push(...shortcuts);
    else sections.push({ title, shortcuts: [...shortcuts] });
  }
  return sections;
}
