/**
 * Shortcut helpers shared by the config store, main process and settings UI.
 * Accelerators use Electron's globalShortcut syntax (e.g. Alt+J,
 * Control+Alt+J). A shortcut needs a modifier unless it is a function key.
 */

export const DEFAULT_HOTKEY = 'Alt+J';
export const FALLBACK_HOTKEYS = ['Control+Alt+J', 'Control+Shift+J'];

const MODIFIER_ORDER = ['Control', 'Alt', 'Shift', 'Super'] as const;
type Modifier = (typeof MODIFIER_ORDER)[number];

const MODIFIER_ALIASES: Record<string, Modifier> = {
  control: 'Control',
  ctrl: 'Control',
  alt: 'Alt',
  option: 'Alt',
  shift: 'Shift',
  super: 'Super',
  meta: 'Super',
  cmd: 'Super',
  command: 'Super',
  win: 'Super',
  windows: 'Super',
};

const KEY_ALIASES: Record<string, string> = {
  return: 'Return',
  enter: 'Return',
  space: 'Space',
  spacebar: 'Space',
  esc: 'Escape',
  escape: 'Escape',
  up: 'Up',
  arrowup: 'Up',
  down: 'Down',
  arrowdown: 'Down',
  left: 'Left',
  arrowleft: 'Left',
  right: 'Right',
  arrowright: 'Right',
  pageup: 'PageUp',
  pagedown: 'PageDown',
  backspace: 'Backspace',
  delete: 'Delete',
  del: 'Delete',
  insert: 'Insert',
  home: 'Home',
  end: 'End',
  tab: 'Tab',
};

function canonicalKey(token: string): string | null {
  const lower = token.toLowerCase();
  if (KEY_ALIASES[lower]) return KEY_ALIASES[lower];
  if (/^[a-z]$/i.test(token)) return token.toUpperCase();
  if (/^[0-9]$/.test(token)) return token;
  if (/^f([1-9]|1[0-9]|2[0-4])$/i.test(token)) return token.toUpperCase();
  return null;
}

function isFunctionKey(token: string): boolean {
  return /^F([1-9]|1[0-9]|2[0-4])$/.test(token);
}

/**
 * Canonicalise a user/UI/config accelerator. Returns null when the shortcut
 * is not something electron can register or is too easy to hit by accident.
 */
export function normalizeHotkey(value: string): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const tokens = value
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean);
  if (!tokens.length) return null;
  const modifiers = new Set<Modifier>();
  let key: string | null = null;
  for (const token of tokens) {
    const modifier = MODIFIER_ALIASES[token.toLowerCase()];
    if (modifier) {
      modifiers.add(modifier);
      continue;
    }
    const candidate = canonicalKey(token);
    if (!candidate || key) return null;
    key = candidate;
  }
  if (!key || key === 'Escape') return null;
  if (key === 'F4' && modifiers.has('Alt')) return null;
  if (modifiers.size === 0 && !isFunctionKey(key)) return null;
  const ordered = MODIFIER_ORDER.filter((modifier) => modifiers.has(modifier));
  return [...ordered, key].join('+');
}

/** Preferred shortcut first, then the safe fallbacks. */
export function hotkeyCandidates(preferred: string): string[] {
  const normalized = normalizeHotkey(preferred) ?? DEFAULT_HOTKEY;
  return Array.from(new Set([normalized, DEFAULT_HOTKEY, ...FALLBACK_HOTKEYS]));
}

export interface HotkeyKeyEventLike {
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
  key: string;
}

/** Turn a DOM keydown into an Electron accelerator for the recorder UI. */
export function hotkeyFromKeyEvent(event: HotkeyKeyEventLike): { accelerator?: string; error?: string } {
  const key = event.key;
  if (['Control', 'Shift', 'Alt', 'Meta', 'AltGraph', 'OS', 'Dead'].includes(key)) {
    return {};
  }
  if (key === 'Escape') return {};
  const token = key === ' ' || key === 'Spacebar' ? 'Space' : key;
  const modifiers: string[] = [];
  if (event.ctrlKey) modifiers.push('Control');
  if (event.altKey) modifiers.push('Alt');
  if (event.shiftKey) modifiers.push('Shift');
  if (event.metaKey) modifiers.push('Super');
  const accelerator = normalizeHotkey([...modifiers, token].join('+'));
  if (accelerator) return { accelerator };
  if (event.altKey && token === 'F4') {
    return { error: 'Alt+F4 is reserved by Windows. Choose another combination.' };
  }
  if (/^[a-z0-9]$/i.test(token) && modifiers.length === 0) {
    return { error: 'Hold Ctrl, Alt, Shift or Win with a letter or number (or use a function key).' };
  }
  return { error: 'That key is not supported. Use a letter, number, function key, arrow or navigation key.' };
}
