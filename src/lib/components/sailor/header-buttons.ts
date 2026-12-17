import { getContext, setContext } from 'svelte';

/**
 * The header's main buttons in dark mode: raised on the accent, darkening on hover like
 * the light-mode Button does, with the button's own white label. Light mode keeps the
 * Button's own look.
 */
export const headerMainDark = 'dark:bg-accent dark:hover:bg-secondary';

const MENU = Symbol('sailor-header-menu');

/** Marks the header's actions as being in its phone menu, so they render as menu items. */
export const setHeaderMenu = () => setContext(MENU, true);
/** Whether this header action sits in the phone menu rather than the row of buttons. */
export const inHeaderMenu = () => getContext<boolean>(MENU) ?? false;
