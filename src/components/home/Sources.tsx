import { CHAIN, shortAddress } from "@/config/brand";
import { ROUTERS, V4_POOL_MANAGER, USDG, WETH } from "@/config/dex";
import { VENUE_API } from "@/lib/perps/types";

/* The reference's "clients.ts" strip, filled with what Lethra really reads: sources.ts. No logos, no partners. */
const ITEMS = [
  `${CHAIN.name} JSON-RPC (chain ${CHAIN.id})`,
  ...Object.entries(ROUTERS).map(([a, r]) => `${r.name} ${shortAddress(a)}`),
  `v4 PoolManager ${shortAddress(V4_POOL_MANAGER)}`,
  `${WETH.symbol} ${shortAddress(WETH.address)}`,
  `${USDG.symbol} ${shortAddress(USDG.address)}`,
  `perp venue API ${new URL(VENUE_API).host}`,
  "LethraSealedDesk",
];

export function Sources() {
  const row = ITEMS.map((t) => `"${t}"`);
  return (
    <div className="ed" data-reveal>
      <div className="bar">
        <span className="tab" aria-selected="true"><i /><span className="nm">sources.ts</span></span>
        <span className="right">// what every number on this site is read from</span>
      </div>
      <div className="flex items-center gap-4 px-4 py-6 font-mono text-[18px] max-md:text-[15px]">
        <span className="hidden shrink-0 text-[var(--dim)] md:inline">12</span>
        <span className="shrink-0 text-[var(--faint)]">const sources = [</span>
        <div className="mq min-w-0 flex-1">
          <div className="track">
            {[...row, ...row].map((t, i) => (
              <span key={i} className="whitespace-nowrap text-[var(--ink)]">
                {t}
                <span className="text-[var(--faint)]">,</span>
              </span>
            ))}
          </div>
        </div>
        <span className="shrink-0 text-[var(--faint)]">];</span>
      </div>
    </div>
  );
}
