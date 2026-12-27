// Word-card sizing shared by the hover card, Reading settings and tests.
//
// The card keeps one comfortable ratio between width and typography: resizing
// the card scales its text instead of only adding empty space. 388px was the
// original fixed width and remains the scale baseline; the default is wider and
// larger so cards are readable out of the box.

export const CARD_WIDTH_BASE = 388;
export const CARD_WIDTH_MIN = 360;
export const CARD_WIDTH_MAX = 640;
export const CARD_WIDTH_DEFAULT = 440;
export const CARD_WIDTH_STEP = 20;

export const CARD_WIDTH_PRESETS = [
  { width: 370, label: 'Compact' },
  { width: 440, label: 'Comfortable' },
  { width: 520, label: 'Large' },
  { width: 600, label: 'XL' },
] as const;

/** Clamp any persisted or dragged width to the supported range. */
export function clampCardWidth(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return CARD_WIDTH_DEFAULT;
  return Math.min(CARD_WIDTH_MAX, Math.max(CARD_WIDTH_MIN, Math.round(value)));
}

/**
 * Typography scale for a card width. Bounded so the card can get comfortably
 * large without turning into an unreadable poster.
 */
export function cardScaleForWidth(width: number): number {
  const clean = clampCardWidth(width);
  return Math.min(1.65, Math.max(0.9, clean / CARD_WIDTH_BASE));
}

export function cardScalePercent(width: number): number {
  return Math.round(cardScaleForWidth(width) * 100);
}
