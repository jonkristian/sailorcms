import { createContext, type Snippet } from 'svelte';

/** What the settings layout hands its pages: the open page's title and the menu. */
export interface SettingsShell {
  readonly title: string;
  readonly description: string | undefined;
  /** The settings menu; `onPick` runs when an item is chosen (closes the phone sheet). */
  nav: Snippet<[onPick?: () => void]>;
}

export const [getSettingsShell, setSettingsShell] = createContext<SettingsShell>();
