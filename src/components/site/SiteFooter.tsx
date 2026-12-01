import Link from "next/link";
import { BRAND, CHAIN, hasGithub } from "@/config/brand";
import { CaBox } from "@/components/site/CaCopy";
import { BlockChip } from "@/components/site/BlockChip";
import { BackToTop } from "@/components/site/BackToTop";
import { Mark } from "@/components/site/Mark";

/* The reference's footer: the huge mono wordmark, a one-line description, "// label" columns, a mono bottom bar. */
const COLS = [
  {
    h: "// desks",
    links: [
      { href: "/spot", t: "Spot" },
      { href: "/perps", t: "Perps" },
      { href: "/pools", t: "Pools" },
      { href: "/portfolio", t: "Portfolio" },
    ],
  },
  {
    h: "// verify",
    links: [
      { href: "/proof", t: "Proof" },
      { href: "/reserves", t: "Reserves" },
      { href: "/docs", t: "Docs" },
      { href: "/token", t: BRAND.symbol },
    ],
  },
  {
    h: "// machine-readable",
    links: [
      { href: "/api/proof", t: "/api/proof", ext: true },
      { href: "/api/health", t: "/api/health", ext: true },
      { href: "/llms.txt", t: "llms.txt", ext: true },
      { href: CHAIN.explorer, t: "Explorer ↗", ext: true },
      ...(hasGithub ? [{ href: BRAND.github, t: "Source ↗", ext: true }] : []),
      ...(BRAND.hasX ? [{ href: BRAND.x, t: "X ↗", ext: true }] : []),
    ],
  },
] as const;

export function SiteFooter() {
  return (
    <footer className="ftr" data-testid="footer">
      <div className="wrap">
        <div className="flex flex-wrap items-end justify-between gap-8">
          <div className="big flex items-center gap-[0.18em]" aria-hidden="true">
            <Mark className="ftr-mark" />
            <span>
              <span className="b">/</span>lethra<span className="b">/</span>
            </span>
          </div>
          <div className="max-w-[360px] text-right max-md:text-left">
            <p className="body m-0 text-[15px]">
              {BRAND.slogan} {BRAND.tagline}
            </p>
            <div className="mt-3">
              <BlockChip />
            </div>
          </div>
        </div>
        <div className="mt-12 grid gap-10 border-t border-[var(--line)] pt-10 md:grid-cols-[repeat(3,minmax(0,1fr))_minmax(0,1.3fr)]">
          {COLS.map((c) => (
            <div key={c.h}>
              <h5>{c.h}</h5>
              <ul>
                {c.links.map((l) =>
                  "ext" in l ? (
                    <li key={l.href}>
                      <a href={l.href} target={l.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
                        {l.t}
                      </a>
                    </li>
                  ) : (
                    <li key={l.href}>
                      <Link href={l.href}>{l.t}</Link>
                    </li>
                  ),
                )}
              </ul>
            </div>
          ))}
          <div>
            <h5>// token</h5>
            <CaBox testid="footer-ca" />
            <p className="cm sm mt-3">The only address is the one above. No token is needed for anything on this site.</p>
          </div>
        </div>
        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--line)] pt-6">
          <span className="cm sm">
            © {new Date().getFullYear()} {BRAND.name} · {CHAIN.name} ({CHAIN.id}) · not affiliated with Robinhood · not financial advice
          </span>
          <BackToTop />
        </div>
      </div>
    </footer>
  );
}
