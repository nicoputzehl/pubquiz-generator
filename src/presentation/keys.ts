/** Was eine Taste in der Präsentation auslöst. Presenter-Clicker senden meist PageUp/PageDown. */
export type KeyAction = 'next' | 'prev' | 'first' | 'last' | 'jumpList' | 'fullscreen' | 'toggleMedia' | 'restartMedia';

export function keyAction(e: Pick<KeyboardEvent, 'key' | 'altKey' | 'ctrlKey' | 'metaKey'>): KeyAction | null {
  if (e.altKey || e.ctrlKey || e.metaKey) return null; // Browser-/System-Kürzel nicht abfangen
  switch (e.key) {
    case 'ArrowRight':
    case 'ArrowDown':
    case 'PageDown':
    case 'Enter':
      return 'next';
    // Leertaste: auf Video-/Sound-Folien abspielen/pausieren, sonst weiter (siehe Presentation)
    case ' ':
    case 'p':
    case 'P':
      return 'toggleMedia';
    case 'r':
    case 'R':
      return 'restartMedia';
    case 'ArrowLeft':
    case 'ArrowUp':
    case 'PageUp':
    case 'Backspace':
      return 'prev';
    case 'Home':
      return 'first';
    case 'End':
      return 'last';
    // Esc: im Vollbild fängt der Browser Esc selbst ab (beendet Vollbild) → G als Alternative
    case 'Escape':
    case 'g':
    case 'G':
      return 'jumpList';
    case 'f':
    case 'F':
      return 'fullscreen';
    default:
      return null;
  }
}
