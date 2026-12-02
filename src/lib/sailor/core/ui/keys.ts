/** Whether the admin runs on an Apple device, where Ctrl shortcuts use Cmd. */
export const isMac =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.userAgent);

/** A shortcut as written in the code ('Ctrl S', 'Alt ↑') in the keys of this device. */
export function keyLabel(keys: string): string {
  if (!isMac) return keys;
  return keys
    .replace(/\bCtrl\b/g, '⌘')
    .replace(/\bAlt\b/g, '⌥')
    .replace(/\bShift\b/g, '⇧');
}
