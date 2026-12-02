import { getContext, setContext } from 'svelte';

const KEY = Symbol('sailor-header-nested');

/** Mark everything below as inside a section that already has the page header. */
export const setHeaderNested = () => setContext(KEY, true);

/** Whether a `Header` sits inside such a section and should render as a section heading. */
export const isHeaderNested = () => getContext<boolean>(KEY) ?? false;
