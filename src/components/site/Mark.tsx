/* Brand marks from the owner's files (referensi/tools/apply-owner-assets.mjs). ?v= = sha256 prefix of each file; bump when it changes. */

/** The owner's transparent mark (green on clear), shown in full colour: the site is dark only. Without `size`, CSS sets it. */
export function Mark({ size, className }: { size?: number; className?: string }) {
  return (
    <img src="/brand/mark.webp?v=af108d5d" width={size ?? 256} height={size ?? 256} alt="" aria-hidden="true" className={className} style={size ? { width: size, height: size, flex: "none" } : { flex: "none" }} />
  );
}

/** The mark followed by the mono "lethra" wordmark between two dim slashes and the flare block cursor. */
export function Wordmark({ size = 19 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Mark size={Math.round(size * 1.3)} />
      <span className="wm" style={{ fontSize: size }} aria-label="Lethra">
        <span className="b">/</span>lethra<span className="b">/</span>
        <span className="c" aria-hidden="true" />
      </span>
    </span>
  );
}

/** The owner's square logo on its black ground: the token logo on /token. */
export function TokenLogo({ size = 72 }: { size?: number }) {
  return (
    <img src="/brand/mark-tile.webp?v=2f40357b" width={size} height={size} alt="Lethra token logo" style={{ width: size, height: size, flex: "none" }} className="rounded-[14px] border border-[var(--line)]" />
  );
}
