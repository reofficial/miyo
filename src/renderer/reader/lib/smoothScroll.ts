// Smooth, eased wheel scrolling for Miyo.
//
// Native wheel input arrives as discrete steps; on Windows a single notch jumps
// a container by ~100 px in one frame, which reads as "jumpy" next to the rest
// of the app's motion. This module installs one window-level capture wheel
// listener that animates the appropriate vertical scroll container with
// requestAnimationFrame, plus small programmatic helpers used by ReaderView's
// hover-card wheel handling and SenseiPanel's scroll reset.
//
// Design:
// - Only plain vertical wheel input is taken over. Hover-card wheels stay with
//   ReaderView (it owns tall-card scrolling, short-card forwarding and pinned
//   edge chaining), editable controls keep native scrolling/caret behaviour,
//   and ctrl/meta (zoom), shift and horizontal-dominant gestures are untouched.
// - The innermost scrollable ancestor with room in the wheel direction receives
//   the scroll; when it is at its edge we walk outward to the next scrollable
//   ancestor, matching native scroll chaining without the native jump.
// - Repeated wheel ticks accumulate into one clamped target. Each tick restarts
//   an ease-out cubic curve from wherever the content currently is, so a
//   continuous gesture glides and settles ~250-350 ms after the last tick.
// - `prefers-reduced-motion: reduce` applies the target instantly.
// - Active animations are tracked per element and, when announced, broadcast
//   through `miyo:scroll-activity`; ReaderView uses that plus
//   `isSmoothScrolling()` to keep hover cards from opening while content is
//   still gliding. Wheel-driven `smoothScrollBy` announces by default;
//   programmatic `smoothScrollTo` is silent by default so a Sensei scroll reset
//   never suppresses hovering a word in the reading pane (or vice versa).
//   Callers can override either default with `{ announce: true | false }`.

export const SCROLL_ACTIVITY_EVENT = 'miyo:scroll-activity';

export interface ScrollActivityDetail {
  el: HTMLElement;
  active: boolean;
  top: number;
}

export interface SmoothScrollOptions {
  /**
   * Broadcast `miyo:scroll-activity` for this glide. Defaults to true for
   * `smoothScrollBy` (wheel-driven) and false for `smoothScrollTo`
   * (programmatic). Active/inactive events are always paired per element.
   */
  announce?: boolean;
}

interface ScrollAnimation {
  from: number;
  to: number;
  start: number;
  duration: number;
  raf: number;
  /** Whether this glide has announced itself through SCROLL_ACTIVITY_EVENT. */
  announced: boolean;
}

/** Visual settle window for a single wheel tick (short, quick, never floaty). */
const DURATION_MIN_MS = 250;
const DURATION_MAX_MS = 350;
const DURATION_BASE_MS = 230;
const DURATION_PER_PX_MS = 0.16;

const DISTANCE_EPSILON_PX = 0.5;
const ROOM_EPSILON_PX = 1;
const WHEEL_DELTA_EPSILON = 0.01;
const LINE_HEIGHT_FALLBACK_PX = 16;
const PAGE_HEIGHT_FALLBACK_PX = 800;

const SCROLLABLE_OVERFLOW = new Set(['auto', 'scroll', 'overlay']);

const animations = new Map<HTMLElement, ScrollAnimation>();
let wheelInstalled = false;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function maxScrollTop(el: HTMLElement): number {
  return Math.max(0, el.scrollHeight - el.clientHeight);
}

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function emitActivity(el: HTMLElement, active: boolean, top: number): void {
  window.dispatchEvent(
    new CustomEvent<ScrollActivityDetail>(SCROLL_ACTIVITY_EVENT, {
      detail: { el, active, top },
    }),
  );
}

/** The eased curve: fast response up front, long soft landing. */
function easeOutCubic(progress: number): number {
  return 1 - Math.pow(1 - progress, 3);
}

/**
 * Animate `el` to `target` from its current position. A new call while an
 * animation is in flight re-anchors the curve at the current scroll offset but
 * keeps the caller's accumulated target, so rapid wheel ticks build up distance
 * instead of restarting from zero.
 *
 * `announce` controls whether listeners are told about the glide. Events stay
 * paired even when a silent programmatic glide takes over an announced one (or
 * the reverse): the old announcement is closed and the new one opened.
 */
function animateTo(el: HTMLElement, target: number, announce: boolean): void {
  const max = maxScrollTop(el);
  const nextTarget = clamp(target, 0, max);
  const current = el.scrollTop;
  const existing = animations.get(el);
  const reduced = prefersReducedMotion();

  if (reduced || Math.abs(nextTarget - current) < DISTANCE_EPSILON_PX) {
    if (existing) {
      cancelAnimationFrame(existing.raf);
      animations.delete(el);
      el.scrollTop = nextTarget;
      if (existing.announced) emitActivity(el, false, nextTarget);
    } else {
      el.scrollTop = nextTarget;
    }
    return;
  }

  if (existing) {
    cancelAnimationFrame(existing.raf);
    // Re-anchoring an in-flight glide keeps the same announcement; switching
    // between announced (wheel) and silent (programmatic) must close/open it so
    // listeners that mirror activity in a Set never get stuck.
    if (existing.announced && !announce) emitActivity(el, false, current);
    if (!existing.announced && announce) emitActivity(el, true, nextTarget);
  } else if (announce) {
    emitActivity(el, true, nextTarget);
  }

  // Small nudges settle at the floor; a big page-forward takes the ceiling.
  const distance = Math.abs(nextTarget - current);
  const duration = clamp(
    DURATION_BASE_MS + distance * DURATION_PER_PX_MS,
    DURATION_MIN_MS,
    DURATION_MAX_MS,
  );

  const anim: ScrollAnimation = {
    from: current,
    to: nextTarget,
    start: performance.now(),
    duration,
    raf: 0,
    announced: announce,
  };
  animations.set(el, anim);

  const step = (now: number) => {
    if (animations.get(el) !== anim) return;
    if (!el.isConnected) {
      // Detached mid-flight (e.g. modal unmounted); drop the loop quietly.
      animations.delete(el);
      if (anim.announced) emitActivity(el, false, el.scrollTop);
      return;
    }
    const progress = clamp((now - anim.start) / anim.duration, 0, 1);
    const maxNow = maxScrollTop(el);
    const top = clamp(anim.from + (anim.to - anim.from) * easeOutCubic(progress), 0, maxNow);
    el.scrollTop = top;
    if (progress >= 1) {
      const finalTop = clamp(anim.to, 0, maxNow);
      el.scrollTop = finalTop;
      animations.delete(el);
      if (anim.announced) emitActivity(el, false, finalTop);
      return;
    }
    anim.raf = requestAnimationFrame(step);
  };
  anim.raf = requestAnimationFrame(step);
}

/**
 * Glide `el` by `delta` pixels; repeated calls accumulate into one target.
 * Wheel-driven scrolling, so it announces scroll activity by default.
 */
export function smoothScrollBy(
  el: HTMLElement,
  delta: number,
  options: SmoothScrollOptions = {},
): void {
  if (!el || !Number.isFinite(delta) || delta === 0) return;
  const existing = animations.get(el);
  // Accumulate on the pending target of a wheel-driven glide so back-to-back
  // ticks keep their distance. A silent programmatic glide (e.g. Sensei's reset)
  // is not part of the wheel gesture, so a tick takes over from the current
  // offset instead of chasing the programmatic target.
  const base = existing?.announced ? existing.to : el.scrollTop;
  animateTo(el, base + delta, options.announce ?? true);
}

/**
 * Glide `el` to an absolute scroll offset (clamped to its current range).
 * Programmatic (e.g. Sensei's reset to top), so it stays silent by default and
 * does not suppress hover cards elsewhere; pass `{ announce: true }` to opt in.
 */
export function smoothScrollTo(
  el: HTMLElement,
  top: number,
  options: SmoothScrollOptions = {},
): void {
  if (!el || !Number.isFinite(top)) return;
  animateTo(el, top, options.announce ?? false);
}

/** True while any (or the given) element has a smooth scroll in flight. */
export function isSmoothScrolling(el?: HTMLElement | null): boolean {
  if (el) return animations.has(el);
  return animations.size > 0;
}

/** Where an in-flight smooth scroll is heading, or the current offset. */
export function smoothScrollTarget(el: HTMLElement): number {
  const anim = animations.get(el);
  return clamp(anim ? anim.to : el.scrollTop, 0, maxScrollTop(el));
}

/** True when `el` is a vertical scroll container the wheel can move. */
export function isScrollableY(el: HTMLElement): boolean {
  if (el.scrollHeight <= el.clientHeight + ROOM_EPSILON_PX) return false;
  const overflowY = window.getComputedStyle(el).overflowY;
  if (SCROLLABLE_OVERFLOW.has(overflowY)) return true;
  // The document root scrolls the viewport with `overflow: visible`; every
  // other element needs an explicit scrollable overflow.
  return el === document.scrollingElement && overflowY !== 'hidden' && overflowY !== 'clip';
}

function hasRoomInDirection(el: HTMLElement, deltaY: number): boolean {
  const max = maxScrollTop(el);
  if (max <= 0) return false;
  const top = clamp(el.scrollTop, 0, max);
  if (deltaY > 0) return top < max - ROOM_EPSILON_PX;
  if (deltaY < 0) return top > ROOM_EPSILON_PX;
  return false;
}

/**
 * Innermost vertical scroll container at or above `start` that still has room
 * to move in the direction of `deltaY`; walks outward when inner containers are
 * at their edge. Returns null when nothing can scroll that way.
 */
export function findScrollableAncestor(start: Element | null, deltaY = 0): HTMLElement | null {
  let node: Element | null = start;
  while (node && node !== document.body && node !== document.documentElement) {
    if (node instanceof HTMLElement && isScrollableY(node) && hasRoomInDirection(node, deltaY)) {
      return node;
    }
    node = node.parentElement;
  }
  const root = document.scrollingElement;
  if (root instanceof HTMLElement && isScrollableY(root) && hasRoomInDirection(root, deltaY)) {
    return root;
  }
  return null;
}

const EDITABLE_SELECTOR = 'input, textarea, select, [role="textbox"]';

function isEditableTarget(target: Element): boolean {
  if (target.closest(EDITABLE_SELECTOR)) return true;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  const editable = target.closest('[contenteditable]');
  return !!editable && editable.getAttribute('contenteditable') !== 'false';
}

function lineHeightFor(target: Element | null): number {
  if (target instanceof HTMLElement) {
    const lineHeight = parseFloat(window.getComputedStyle(target).lineHeight);
    if (Number.isFinite(lineHeight) && lineHeight > 0) return lineHeight;
  }
  return LINE_HEIGHT_FALLBACK_PX;
}

/** Convert line/page wheel deltas into pixels for `scroller`. */
export function normalizeWheelDeltaY(event: WheelEvent, scroller: HTMLElement): number {
  if (event.deltaMode === 1) {
    return event.deltaY * lineHeightFor(event.target instanceof Element ? event.target : null);
  }
  if (event.deltaMode === 2) {
    return event.deltaY * (scroller.clientHeight || window.innerHeight || PAGE_HEIGHT_FALLBACK_PX);
  }
  return event.deltaY;
}

/**
 * Install the app-wide wheel smoother. Guarded so it only ever installs once;
 * the returned cleanup uninstalls it (useful for tests/hot reload).
 */
export function installSmoothWheel(): () => void {
  if (wheelInstalled) return () => undefined;
  wheelInstalled = true;

  const onWheel = (event: WheelEvent) => {
    if (event.defaultPrevented) return;
    // Ctrl/Meta = zoom (also trackpad pinch); Shift = horizontal scroll or
    // selection extension; horizontal-dominant gestures stay native.
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    const rawDeltaY = event.deltaY;
    if (!Number.isFinite(rawDeltaY) || Math.abs(rawDeltaY) < WHEEL_DELTA_EPSILON) return;
    if (Math.abs(rawDeltaY) <= Math.abs(event.deltaX)) return;

    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    // Hover cards own their wheel handling in ReaderView (tall-card scroll,
    // short-card forwarding, pinned-card edge chaining).
    if (target.closest('[data-hover-card]')) return;
    if (isEditableTarget(target)) return;

    const scroller = findScrollableAncestor(target, rawDeltaY);
    if (!scroller) return;
    event.preventDefault();
    smoothScrollBy(scroller, normalizeWheelDeltaY(event, scroller));
  };

  window.addEventListener('wheel', onWheel, { passive: false, capture: true });
  return () => {
    window.removeEventListener('wheel', onWheel, true);
    wheelInstalled = false;
  };
}
