import type { Component } from 'svelte';

/** Something the current page can do, offered in the Ctrl+K palette. */
export interface PaletteCommand {
  id: string;
  label: string;
  /** The heading it's listed under. */
  group: string;
  icon?: Component;
  /** Its own shortcut, shown beside it, e.g. 'Ctrl S'. */
  keys?: string;
  /** More words it's found by. */
  keywords?: string[];
  /** A muted line after the label. */
  hint?: string;
  run: () => void;
}

// The page that's open provides its commands; the palette in the admin layout lists them.
// A getter, so they stay as current as the page's own state.
let source = $state<(() => PaletteCommand[]) | null>(null);

export const palette = {
  get commands(): PaletteCommand[] {
    return source?.() ?? [];
  },
  /** Offer these commands while the page is open; returns the cleanup for unmount. */
  provide(commands: () => PaletteCommand[]) {
    source = commands;
    return () => {
      if (source === commands) source = null;
    };
  }
};

/** Commands whose label, group or keywords hold every word of the query. */
export function matchCommands(commands: PaletteCommand[], query: string): PaletteCommand[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return commands;
  return commands.filter((command) => {
    const text = [command.label, command.group, command.hint, ...(command.keywords ?? [])]
      .join(' ')
      .toLowerCase();
    return words.every((word) => text.includes(word));
  });
}
