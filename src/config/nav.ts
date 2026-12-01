import { BRAND } from "@/config/brand";

/** Six desks, as the owner asked (spot, perps, pools, portfolio, proof, reserves), then the docs and the token. */
export const NAV = [
  { href: "/spot", label: "Spot", file: "spot.sol" },
  { href: "/perps", label: "Perps", file: "perps.api" },
  { href: "/pools", label: "Pools", file: "pools.tx" },
  { href: "/portfolio", label: "Portfolio", file: "portfolio.ts" },
  { href: "/proof", label: "Proof", file: "proof.md" },
  { href: "/reserves", label: "Reserves", file: "reserves.md" },
  { href: "/docs", label: "Docs", file: "docs.md" },
  { href: "/token", label: BRAND.symbol, file: "token.md" },
] as const;

/** Every public route, for the sitemap. */
export const ROUTES = ["/", "/spot", "/perps", "/pools", "/portfolio", "/proof", "/reserves", "/docs", "/token"] as const;
