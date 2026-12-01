"use client";

import { useRef, useState } from "react";

/*
 * The reference's stacked notes, used for facts instead of quotes (there are no testimonials): what stays private and what is
 * public on the sealed desk. Drag the top note away or use the arrows.
 */
const NOTES = [
  { n: "01", h: <>The size of a sealed order is <em>never on chain</em> until every slice has been touched.</>, s: "private" },
  { n: "02", h: <>Your cover is public. It is an <em>upper bound</em>, not your size: add extra to blur it.</>, s: "public" },
  { n: "03", h: <>Cover both tokens and <em>the side does not show</em> until the first fill.</>, s: "private" },
  { n: "04", h: <>A fill reveals <em>one slice</em>: its amount, its price, its counterparty. Nothing else.</>, s: "public" },
  { n: "05", h: <>Only you can cancel. Your cover comes back <em>whole, at any time</em>, before or after expiry.</>, s: "rule" },
  { n: "06", h: <>On an AMM, your minimum out <em>is your slippage setting</em>, readable by everyone.</>, s: "public" },
];

export function Notes() {
  const [top, setTop] = useState(0);
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef<number | null>(null);
  const next = (d: number) => setTop((t) => (t + d + NOTES.length) % NOTES.length);
  return (
    <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <div data-reveal>
        <p className="cm m-0">// notes</p>
        <h2 className="h2 mt-4">
          Six facts, <em>no promises.</em>
        </h2>
        <p className="body mt-5 max-w-[420px]">What the sealed desk keeps private and what it does not, as the contract enforces it.</p>
        <div className="mt-8 flex items-center gap-3">
          <button type="button" className="circ" onClick={() => next(-1)} aria-label="Previous note">←</button>
          <button type="button" className="circ" onClick={() => next(1)} aria-label="Next note">→</button>
          <span className="cm ml-2">// drag the top note away</span>
        </div>
      </div>
      <div className="stack" data-reveal>
        {NOTES.map((note, i) => {
          const depth = (i - top + NOTES.length) % NOTES.length;
          if (depth > 3) return null;
          const isTop = depth === 0;
          return (
            <article
              key={note.n}
              className="card"
              style={{
                zIndex: 10 - depth,
                transform: isTop ? `translateX(${dx}px) rotate(${dx / 40}deg)` : `translate(${depth * 8}px, ${depth * 10}px) rotate(${depth % 2 ? 1.2 : -1.4}deg)`,
                opacity: depth > 2 ? 0 : 1,
                transition: dragging && isTop ? "none" : undefined,
              }}
              onPointerDown={(e) => {
                if (!isTop) return;
                start.current = e.clientX;
                setDragging(true);
                (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
              }}
              onPointerMove={(e) => isTop && start.current !== null && setDx(e.clientX - start.current)}
              onPointerUp={() => {
                if (!isTop) return;
                if (Math.abs(dx) > 90) next(1);
                start.current = null;
                setDragging(false);
                setDx(0);
              }}
            >
              <span className="cm">// note {note.n} of 0{NOTES.length} · {note.s}</span>
              <h4>{note.h}</h4>
              <span className="seal">{note.s === "private" ? "sealed" : note.s === "public" ? "public" : "rule"}</span>
            </article>
          );
        })}
      </div>
    </div>
  );
}
