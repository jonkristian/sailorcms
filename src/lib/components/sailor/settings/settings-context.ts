import { createContext, type Snippet } from 'svelte';

/** What the settings layout hands its pages: the open page's title and the menu. */
export interface SettingsShell {
  readonly title: string;
  readonly description: string | undefined;
  /** The settings menu, a column beside the page on wide screens. */
  nav: Snippet;
  /** The same menu as one scrolling row of pills, under the header on smaller screens. */
  tabs: Snippet;
}

export const [getSettingsShell, setSettingsShell] = createContext<SettingsShell>();
