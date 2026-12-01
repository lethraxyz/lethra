"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { NAV } from "@/config/nav";
import { BRAND } from "@/config/brand";
import { Wordmark } from "@/components/site/Mark";
import { CaBox } from "@/components/site/CaCopy";
import { NavWallet } from "@/components/wallet/WalletButton";

/*
 * The reference's header: wordmark left, plain nav links with an underline that sweeps in, an outlined pill on the right.
 * It hides while scrolling down and returns on the way up (.45 s), and gains a hairline after 8 px.
 */
export function SiteHeader() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [hide, setHide] = useState(false);
  const last = useRef(0);
  useEffect(() => {
    const on = () => {
      const y = window.scrollY;
      setScrolled(y > 8);
      setHide(y > 240 && y > last.current + 4);
      if (y < last.current - 4 || y < 240) setHide(false);
      last.current = y;
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <>
      <header className={`hdr ${scrolled ? "scrolled" : ""} ${hide && !open ? "hide" : ""}`}>
        <div className="wrap in">
          <Link href="/" aria-label={`${BRAND.name} home`} className="shrink-0">
            <Wordmark />
          </Link>
          <nav aria-label="Main" className="navl">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} aria-current={path === n.href || path.startsWith(`${n.href}/`) ? "page" : undefined}>
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-3 max-[1180px]:ml-auto">
            <CaBox compact testid="ca-pill" className="hidden max-w-[230px] min-[1380px]:flex" />
            <NavWallet label="Connect" />
            <button type="button" className="menu-btn" aria-expanded={open} aria-controls="drawer" onClick={() => setOpen((v) => !v)} data-testid="menu-open">
              {open ? "// close" : "// menu"}
            </button>
          </div>
        </div>
      </header>
      {open ? (
        <nav id="drawer" className="drawer" aria-label="Main (small screens)" data-testid="menu">
          {[{ href: "/", label: "Home", file: "index.md" }, ...NAV].map((n, i) => (
            <Link key={n.href} href={n.href} className="it" aria-current={path === n.href ? "page" : undefined} onClick={() => setOpen(false)}>
              <span>{n.label}</span>
              <span className="cm">
                {String(i).padStart(2, "0")} · {n.file}
              </span>
            </Link>
          ))}
          <CaBox testid="menu-ca" className="mt-6" />
        </nav>
      ) : null}
    </>
  );
}
