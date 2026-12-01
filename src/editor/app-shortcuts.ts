export type AppShortcutAction =
  | 'select'
  | 'pan'
  | 'room'
  | 'connect'
  | 'delete'
  | 'undo'
  | 'redo'
  | 'save'
  | 'fit'
  | 'zoom-in'
  | 'zoom-out'
  | 'escape';

export interface AppShortcutEvent {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

export function appShortcut(event: AppShortcutEvent): AppShortcutAction | null {
  if (event.key === 'Escape') return 'escape';

  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') return 'save';
  if ((event.ctrlKey || event.metaKey) && ['z', 'y'].includes(event.key.toLowerCase())) {
    return event.shiftKey || event.key.toLowerCase() === 'y' ? 'redo' : 'undo';
  }
  if (event.ctrlKey || event.metaKey || event.altKey) return null;

  const shortcuts: Record<string, AppShortcutAction> = {
    v: 'select',
    h: 'pan',
    r: 'room',
    c: 'connect',
    Delete: 'delete',
    Backspace: 'delete',
    f: 'fit',
    '+': 'zoom-in',
    '=': 'zoom-in',
    '-': 'zoom-out',
  };
  return shortcuts[event.key] || null;
}
