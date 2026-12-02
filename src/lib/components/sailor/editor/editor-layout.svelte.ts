import { uiPreference, setUiPreference } from '../ui-preferences.svelte';

export type EditorLayout = 'comfortable' | 'power';

/** The signed-in user's editor layout. `compact` was power editing's earlier name. */
export function editorLayout(): EditorLayout {
  const saved = uiPreference('editor_layout') as string | undefined;
  return saved === 'power' || saved === 'compact' ? 'power' : 'comfortable';
}

/** Power editing: fewer visuals, dense rows and keyboard first. */
export function isPower() {
  return editorLayout() === 'power';
}

export function setEditorLayout(next: EditorLayout) {
  setUiPreference('editor_layout', next);
}

export function toggleEditorLayout() {
  setEditorLayout(isPower() ? 'comfortable' : 'power');
}

/** True when a key press happens inside a dialog or a native select, which own their arrow keys. */
export function inDialog(e: KeyboardEvent) {
  const target = e.target as HTMLElement | null;
  return !!target?.closest?.('[role="dialog"], [role="alertdialog"], select');
}

/** True when a key press is typing into a field, so single-key shortcuts should stay out. */
export function isTyping(e: KeyboardEvent) {
  const target = e.target as HTMLElement | null;
  return !!target?.closest?.(
    'input, textarea, select, [contenteditable=""], [contenteditable="true"]'
  );
}
