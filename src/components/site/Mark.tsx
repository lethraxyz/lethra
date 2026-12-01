/* The wordmark: mono "lethra" between two dim slashes, with the flare block cursor. Placeholder mark until the owner sends a logo. */

export function Wordmark({ size = 19 }: { size?: number }) {
  return (
    <span className="wm" style={{ fontSize: size }} aria-label="Lethra">
      <span className="b">/</span>lethra<span className="b">/</span>
      <span className="c" aria-hidden="true" />
    </span>
  );
}

/** Square glyph for small places (token page tile). */
export function MarkGlyph({ size = 24 }: { size?: number }) {
  return (
    <img src="/brand/mark-tile.webp?v=9275ecb2" width={size} height={size} alt="" aria-hidden="true" style={{ width: size, height: size }} />
  );
}
