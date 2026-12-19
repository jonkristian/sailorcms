import { uiPreference, setUiPreference } from '../ui-preferences.svelte';

export type EditorLayout = 'comfortable' | 'compact';

/** The signed-in user's layout. Older saves may say `power`. */
export function editorLayout(): EditorLayout {
  const saved = uiPreference('editor_layout') as string | undefined;
  return saved === 'compact' || saved === 'power' ? 'compact' : 'comfortable';
}

/** Compact: fewer visuals, dense rows and keyboard first. */
export function isCompact() {
  return editorLayout() === 'compact';
}

export function setEditorLayout(next: EditorLayout) {
  setUiPreference('editor_layout', next);
}

export function toggleEditorLayout() {
  setEditorLayout(isCompact() ? 'comfortable' : 'compact');
}

/** True when a key press happens inside a dialog or a native select, which own their arrow keys. */
export function inDialog(e: Event) {
  const target = e.target as HTMLElement | null;
  return !!target?.closest?.('[role="dialog"], [role="alertdialog"], select');
}

/** True when a key press (or copy, paste) is in a field, so the editor's own shortcuts stay out. */
export function isTyping(e: Event) {
  const target = e.target as HTMLElement | null;
  return !!target?.closest?.(
    'input, textarea, select, [contenteditable=""], [contenteditable="true"]'
  );
}
