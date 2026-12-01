"use client";

export function BackToTop() {
  return (
    <button type="button" className="cm sm border-0 bg-transparent text-[var(--ink)]" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
      back to top ↑
    </button>
  );
}
