"use client";

import { useEffect, useRef } from "react";

/*
 * Hero art (MOTION.txt): a dithered "order slip" drawn on a canvas over a field of grey pixel squares. The slip's rows settle
 * from noise into place; the sealed rows (size, limit, remaining) keep re-dithering and never resolve, the public rows stay
 * crisp, one flare square marks the fill. Paused off screen and in hidden tabs; a still frame with reduced motion.
 */
const ROWS: { w: number; sealed: boolean }[] = [
  { w: 0.62, sealed: false }, // pair
  { w: 0.44, sealed: true }, // side
  { w: 0.78, sealed: true }, // size
  { w: 0.56, sealed: true }, // limit
  { w: 0.7, sealed: false }, // cover
  { w: 0.38, sealed: false }, // filled
  { w: 0.66, sealed: true }, // remaining
];

export function HeroArt() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let visible = true;
    let t0 = performance.now();
    const cell = 6;
    let W = 0;
    let H = 0;
    let field: { x: number; y: number; g: number; s: number }[] = [];
    const resize = () => {
      const r = c.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = Math.max(1, Math.floor(r.width));
      H = Math.max(1, Math.floor(r.height));
      c.width = W * dpr;
      c.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      field = [];
      const n = Math.floor((W * H) / 2600);
      for (let i = 0; i < n; i++) field.push({ x: Math.random() * W, y: Math.random() * H, g: 18 + Math.random() * 40, s: 6 + Math.floor(Math.random() * 3) * 4 });
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(c);
    const io = new IntersectionObserver((e) => (visible = Boolean(e[0]?.isIntersecting)));
    io.observe(c);
    const rand = (a: number) => {
      const x = Math.sin(a * 12.9898) * 43758.5453;
      return x - Math.floor(x);
    };
    const draw = (now: number) => {
      const t = (now - t0) / 1000;
      ctx.clearRect(0, 0, W, H);
      // grey pixel field, drifting slowly
      for (const p of field) {
        const y = (p.y + t * (p.s === 6 ? 2 : 4)) % H;
        ctx.fillStyle = `rgba(236,239,230,${(p.g / 255) * 0.5})`;
        ctx.fillRect(Math.round(p.x / cell) * cell, Math.round(y / cell) * cell, p.s, p.s);
      }
      // the slip
      const sw = Math.min(W * 0.62, 380);
      const rowH = 30;
      const sh = ROWS.length * (rowH + 12) + 70;
      const sx = Math.round((W - sw) / 2 / cell) * cell;
      const sy = Math.round((H - sh) / 2 / cell) * cell;
      const settle = reduced ? 1 : Math.min(1, t / 1.4);
      // frame (dotted)
      ctx.fillStyle = "rgba(236,239,230,0.55)";
      for (let x = sx; x <= sx + sw; x += cell * 2) {
        ctx.fillRect(x, sy, 2, 2);
        ctx.fillRect(x, sy + sh, 2, 2);
      }
      for (let y = sy; y <= sy + sh; y += cell * 2) {
        ctx.fillRect(sx, y, 2, 2);
        ctx.fillRect(sx + sw, y, 2, 2);
      }
      // header bar
      for (let x = sx + 18; x < sx + 18 + sw * 0.3; x += cell) ctx.fillRect(x, sy + 22, cell - 2, cell - 2);
      ROWS.forEach((r, i) => {
        const y = sy + 52 + i * (rowH + 12);
        const len = Math.floor(((sw - 36) * r.w) / cell);
        // label dots
        ctx.fillStyle = "rgba(236,239,230,0.35)";
        for (let k = 0; k < 6; k++) ctx.fillRect(sx + 18 + k * cell, y + rowH - 8, 3, 3);
        for (let k = 0; k < len; k++) {
          for (let j = 0; j < 3; j++) {
            const px = sx + 18 + k * cell;
            const py = y + j * cell;
            const seed = i * 1000 + k * 7 + j * 131;
            const appear = rand(seed) < settle * 1.15;
            if (!appear) continue;
            let a: number;
            if (r.sealed) {
              const flick = reduced ? rand(seed + 3) : rand(seed + Math.floor(t * 6) * 0.37);
              a = flick > 0.55 ? 0.85 : 0.12;
            } else a = 0.92;
            ctx.fillStyle = `rgba(236,239,230,${a})`;
            ctx.fillRect(px, py, cell - 1, cell - 1);
          }
        }
        if (i === 5) {
          ctx.fillStyle = "#ccff00";
          ctx.fillRect(sx + 18 + len * cell + cell, y, cell * 3 - 1, cell * 3 - 1);
        }
      });
      if (!reduced && visible && document.visibilityState === "visible") raf = requestAnimationFrame(draw);
      else if (!reduced) raf = window.setTimeout(() => requestAnimationFrame(draw), 400) as unknown as number;
    };
    raf = requestAnimationFrame(draw);
    const onVis = () => {
      if (document.visibilityState === "visible") t0 = performance.now() - 1500;
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);
  return <canvas ref={ref} className="h-full w-full" style={{ imageRendering: "pixelated" }} aria-hidden="true" />;
}
