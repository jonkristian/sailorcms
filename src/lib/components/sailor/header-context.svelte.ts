import { getContext, setContext, type Component, type Snippet } from 'svelte';

const KEY = Symbol('sailor-header-section');

/** What a page's `Header` adds to the section's header: its actions and count. The section's layout knows its titles. */
export interface PageHeader {
  itemCount?: number;
  showCountBadge?: boolean;
  showAddButton?: boolean;
  addButtonAction?: () => void;
  addLabel?: string;
  addIcon?: Component;
  addKey?: string;
  showExpandCollapseButton?: boolean;
  expandCollapseAction?: (expanded: boolean) => void;
  expanded?: boolean;
  submitting?: boolean;
  meta?: Snippet;
  actions?: Snippet;
  primary?: Snippet;
}

/**
 * A section whose layout draws the page header (settings): the page's `Header` hands its
 * actions and count up instead of drawing its own.
 */
export class HeaderSection {
  header = $state<(() => PageHeader) | null>(null);

  /** Show `header` until the page that set it goes; returns the clean-up. */
  claim(header: () => PageHeader): () => void {
    this.header = header;
    return () => {
      if (this.header === header) this.header = null;
    };
  }
}

/** Give the pages below `section`; see `HeaderSectionScope`. */
export const provideHeaderSection = (section: HeaderSection) => setContext(KEY, section);

/** The section a `Header` or side panel sits in, if any. */
export const getHeaderSection = () => getContext<HeaderSection | undefined>(KEY);
