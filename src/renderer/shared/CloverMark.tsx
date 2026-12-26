const LEAF =
  'M 0 0 C -12 -16 -42 -34 -55 -62 C -67 -88 -59 -116 -34 -126 C -24 -130 -12 -128 -4 -120 C -2 -118 -1 -116 0 -114 C 1 -116 2 -118 4 -120 C 12 -128 24 -130 34 -126 C 59 -116 67 -88 55 -62 C 42 -34 12 -16 0 0 Z';

/**
 * Miyo's compact brand mark: a four-leaf clover with a little four-petal
 * flower in the middle. It condenses the app icon for title bar, splash and
 * overlay use; the full icon adds the 見読 wordmark.
 */
export function CloverMark({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="-150 -150 300 300" aria-hidden="true" focusable="false">
      <g
        fill="currentColor"
        stroke="rgba(255, 255, 255, 0.55)"
        strokeWidth="2.6"
        strokeLinejoin="round"
      >
        <path d={LEAF} />
        <path d={LEAF} transform="rotate(90)" />
        <path d={LEAF} transform="rotate(180)" />
        <path d={LEAF} transform="rotate(270)" />
      </g>
      <g>
        <circle r="26" fill="rgba(18, 48, 36, 0.55)" />
        <g fill="#f4e4b5">
          <ellipse cx="0" cy="-15" rx="9.5" ry="15" />
          <ellipse cx="15" cy="0" rx="15" ry="9.5" />
          <ellipse cx="0" cy="15" rx="9.5" ry="15" />
          <ellipse cx="-15" cy="0" rx="15" ry="9.5" />
        </g>
        <circle r="6.5" fill="#fbf2d7" />
        <circle r="2.4" fill="#2a5b43" />
      </g>
    </svg>
  );
}
