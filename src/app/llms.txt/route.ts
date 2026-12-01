import { BRAND, CHAIN, TOKEN, hasGithub } from "@/config/brand";
import { CONTRACTS, deskLive } from "@/config/contracts";
import { VENUE_API } from "@/lib/perps/types";

export const dynamic = "force-static";

export function GET() {
  const lines = [
    `# ${BRAND.name}`,
    "",
    `> ${BRAND.slogan} ${BRAND.tagline} ${BRAND.name} shows, for a real order or trade on ${CHAIN.name}, what the trader, the party in the middle (counterparty, RPC provider and sequencer, or venue) and the public can read before signing, after broadcast, after inclusion and after each fill. Three sources: swaps on ${CHAIN.name} pools decoded from their own calldata and logs; the perp venue's public API (resting orders with account, full and remaining size; trades with both accounts and the taker's position before); and LethraSealedDesk, a contract where a resting order's size and limit stay off the chain until a slice fills. Not affiliated with Robinhood. No token needed to use any of it.`,
    "",
    `Network: ${CHAIN.name} (chain ${CHAIN.id}), gas ETH`,
    `Spot (sealed desk): ${BRAND.url}/spot`,
    `Perps (venue visibility): ${BRAND.url}/perps`,
    `Pools (swap visibility): ${BRAND.url}/pools (decode one: ${BRAND.url}/pools?tx=0x…)`,
    `Portfolio: ${BRAND.url}/portfolio`,
    `Proof (fills, open your own terms): ${BRAND.url}/proof`,
    `Reserves (held vs owed): ${BRAND.url}/reserves`,
    `How it works and what stays private: ${BRAND.url}/docs`,
    `Proof of deployment: ${BRAND.url}/api/proof`,
    `Health: ${BRAND.url}/api/health`,
    `Latest decodable swaps (JSON): ${BRAND.url}/api/swaps`,
    `Decode a swap (JSON): ${BRAND.url}/api/swap?hash=0x…`,
    `Perp venue public data (JSON): ${BRAND.url}/api/perps?market=<id> (source: ${VENUE_API})`,
    `Sealed desk orders, fills, reserves (JSON): ${BRAND.url}/api/desk`,
    `LethraSealedDesk: ${deskLive() ? CONTRACTS.desk : "not deployed yet"}`,
    `Token ${BRAND.symbol}: ${TOKEN.isLive ? BRAND.ca : "TBA (not launched)"}`,
    ...(hasGithub ? [`Source: ${BRAND.github}`] : []),
    ...(BRAND.hasX ? [`X: ${BRAND.x}`] : []),
  ];
  return new Response(lines.join("\n") + "\n", { headers: { "content-type": "text/plain; charset=utf-8" } });
}
