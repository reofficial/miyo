import { useCallback, useEffect, useRef, useState } from 'react';

export const NAV_BACK_HINT = 'Alt+← / Backspace';
export const NAV_FORWARD_HINT = 'Alt+→';

interface NavController {
  back: () => boolean;
  forward: () => boolean;
}

const controllers: NavController[] = [];
let hotkeysInstalled = false;
let suppressed = false;

/** Suppress Back/Forward hotkeys while recording a new global shortcut. */
export function setNavigationSuppressed(value: boolean): void {
  suppressed = value;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  return !!target.closest(
    'input, textarea, select, [contenteditable="true"], [contenteditable=""], [role="textbox"]',
  );
}

/**
 * Backspace and Alt+← go back; Alt+→ goes forward in the topmost drill-down
 * menu (kanji sheet, settings, library study, sentence view, …).
 * Text fields keep their normal editing keys.
 */
export function installNavigationHotkeys(): void {
  if (hotkeysInstalled) return;
  hotkeysInstalled = true;
  window.addEventListener(
    'keydown',
    (event) => {
      if (suppressed || event.defaultPrevented || event.isComposing) return;
      const back = event.key === 'Backspace' || (event.altKey && event.key === 'ArrowLeft');
      const forward = event.altKey && event.key === 'ArrowRight';
      if (!back && !forward) return;
      if (isEditableTarget(event.target)) return;
      const controller = controllers[controllers.length - 1];
      if (!controller) return;
      const handled = back ? controller.back() : controller.forward();
      if (!handled) return;
      event.preventDefault();
      event.stopPropagation();
    },
    true,
  );
}

/**
 * Register a back/forward handler while a drill-down surface is open.
 * The most recently registered (topmost) surface receives the keys first.
 * Handlers return true when they consumed the action (which also lets a
 * surface at its history root close itself).
 */
export function useNavController(
  active: boolean,
  handlers: { back: () => boolean; forward: () => boolean },
): void {
  const ref = useRef(handlers);
  ref.current = handlers;
  useEffect(() => {
    if (!active) return;
    const controller: NavController = {
      back: () => ref.current.back(),
      forward: () => ref.current.forward(),
    };
    controllers.push(controller);
    return () => {
      const index = controllers.lastIndexOf(controller);
      if (index !== -1) controllers.splice(index, 1);
    };
  }, [active]);
}

export interface HistoryState<T> {
  value: T;
  push: (next: T) => void;
  back: () => boolean;
  forward: () => boolean;
  canBack: boolean;
  canForward: boolean;
  reset: (next: T) => void;
}

/** Tiny browser-like history for local menus and tabs (values are serialisable). */
export function useHistoryState<T>(initial: T): HistoryState<T> {
  const stateRef = useRef({ entries: [initial], index: 0 });
  const [snapshot, setSnapshot] = useState({
    value: initial,
    canBack: false,
    canForward: false,
  });

  const sync = useCallback(() => {
    const state = stateRef.current;
    setSnapshot({
      value: state.entries[state.index],
      canBack: state.index > 0,
      canForward: state.index < state.entries.length - 1,
    });
  }, []);

  const push = useCallback(
    (next: T) => {
      const state = stateRef.current;
      if (Object.is(next, state.entries[state.index])) return;
      state.entries = [...state.entries.slice(0, state.index + 1), next];
      state.index = state.entries.length - 1;
      sync();
    },
    [sync],
  );

  const back = useCallback(() => {
    const state = stateRef.current;
    if (state.index <= 0) return false;
    state.index -= 1;
    sync();
    return true;
  }, [sync]);

  const forward = useCallback(() => {
    const state = stateRef.current;
    if (state.index >= state.entries.length - 1) return false;
    state.index += 1;
    sync();
    return true;
  }, [sync]);

  const reset = useCallback(
    (next: T) => {
      stateRef.current = { entries: [next], index: 0 };
      sync();
    },
    [sync],
  );

  return { ...snapshot, push, back, forward, reset };
}
