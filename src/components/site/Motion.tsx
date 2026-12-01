"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/*
 * Site-wide scroll motion (referensi/recon-ui/MOTION.txt). Loops (pings, wire dot, glow, arcs) are CSS keyframes in
 * globals.css; this adds what needs the scroll position:
 *   [data-reveal]  rises once in view (.in); --delay staggers siblings
 *   [data-ink]     heading words run the peach -> orange -> green colour sweep once
 *   [data-rows]    children rise in sequence; [data-pop] .pop children pop; [data-type] .type text types; [data-ring] draws
 *   .statement .w  words take their colour one by one as the statement scrolls through the view (scrubbed both ways)
 * Everything is visible by default: hidden start states apply only under html.motion, which MOTION_BOOT sets before paint
 * (and removes again if this script never starts). With prefers-reduced-motion nothing moves. A hidden tab shows everything.
 */

const SEL = "[data-reveal],[data-ink],[data-rows],[data-pop],[data-type],[data-ring]";

export function Motion() {
  const path = usePathname();

  useEffect(() => {
    (window as unknown as { __qMotion?: boolean }).__qMotion = true;
    const root = document.documentElement;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      root.classList.remove("motion");
      document.querySelectorAll<HTMLElement>(".statement .w").forEach((w) => w.classList.add("on"));
      return;
    }
    root.classList.add("motion");

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          io.unobserve(e.target);
          e.target.classList.add("in");
        }
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.06 },
    );
    const watched = new WeakSet<Element>();
    const observe = (scope: ParentNode) => {
      scope.querySelectorAll<HTMLElement>(SEL).forEach((el) => {
        if (watched.has(el)) return;
        watched.add(el);
        el.querySelectorAll<HTMLElement>(":scope[data-rows] > *").forEach((c, i) => c.style.setProperty("--i", String(i)));
        el.querySelectorAll<HTMLElement>(".pop").forEach((c, i) => c.style.setProperty("--i", String(i)));
        io.observe(el);
      });
    };
    observe(document);
    const mo = new MutationObserver((list) => {
      for (const m of list)
        m.addedNodes.forEach((n) => {
          if (!(n instanceof HTMLElement)) return;
          if (n.matches(SEL) && !watched.has(n)) {
            watched.add(n);
            n.querySelectorAll<HTMLElement>(":scope[data-rows] > *").forEach((c, i) => c.style.setProperty("--i", String(i)));
            io.observe(n);
          }
          observe(n);
        });
    });
    mo.observe(document.body, { childList: true, subtree: true });

    // Scrubbed statement: share of words lit = how far the statement has travelled through the middle of the view.
    const statements = [...document.querySelectorAll<HTMLElement>(".statement")];
    const onScroll = () => {
      const vh = window.innerHeight || 800;
      for (const s of statements) {
        const r = s.getBoundingClientRect();
        const k = Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (vh * 0.55)));
        const words = s.querySelectorAll<HTMLElement>(".w");
        const lit = Math.round(k * words.length);
        words.forEach((w, i) => w.classList.toggle("on", i < lit));
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    // A hidden tab may never deliver intersection callbacks: show everything when the page is hidden.
    const onHide = () => {
      if (document.visibilityState !== "hidden") return;
      document.querySelectorAll<HTMLElement>(SEL).forEach((el) => el.classList.add("in"));
      document.querySelectorAll<HTMLElement>(".statement .w").forEach((w) => w.classList.add("on"));
    };
    document.addEventListener("visibilitychange", onHide);
    onHide();
    return () => {
      io.disconnect();
      mo.disconnect();
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [path]);

  return null;
}
