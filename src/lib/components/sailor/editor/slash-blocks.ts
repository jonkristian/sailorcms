import { getContext, setContext } from 'svelte';

const KEY = Symbol('sailor-slash-blocks');

/**
 * Opens the block picker to add a block below the one holding `from`, the text field where
 * `/` was typed. Returns false when there's no block list to add to.
 */
export type SlashBlocks = (from: HTMLElement) => boolean;

/** Lets `/` on an empty line of rich text add a block, in an editor with blocks. */
export function setSlashBlocks(open: SlashBlocks) {
  setContext(KEY, open);
}

export function getSlashBlocks(): SlashBlocks | undefined {
  return getContext<SlashBlocks | undefined>(KEY);
}
