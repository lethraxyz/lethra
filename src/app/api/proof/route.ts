import { BRAND, CHAIN, TOKEN, hasGithub } from "@/config/brand";
import { CONTRACTS, CONTRACT_NAME, deskLive } from "@/config/contracts";
import { ROUTERS, V4_POOL_MANAGER } from "@/config/dex";
import { VENUE_API } from "@/lib/perps/types";
import { allowPublic, tooMany } from "@/lib/guard";
import { getStore } from "@/lib/server/store";
import { deskView } from "@/lib/server/desk";
import { headBlock, rpcBatch } from "@/lib/server/chainread";
import { ok } from "@/lib/server/respond";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/*
 * GET /api/proof: what anyone can check about this deployment in one request: chain id answered by the RPC, latest block,
 * the desk address with whether code is there, counts from the desk's own events, the token, the data sources, the build's
 * commit and the source repository. Linked from llms.txt and the footer.
 */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "proof", 20, 600))) return tooMany();
  let chainId: number | null = null;
  let latest: number | null = null;
  let code: boolean | null = null;
  try {
    latest = await headBlock();
    const r = await rpcBatch<string>([
      { method: "eth_chainId", params: [] },
      { method: "eth_getCode", params: [deskLive() ? CONTRACTS.desk : "0x0000000000000000000000000000000000000000", "latest"] },
    ]);
    chainId = typeof r[0] === "string" ? Number(BigInt(r[0])) : null;
    code = deskLive() ? typeof r[1] === "string" && r[1].length > 2 : null;
  } catch {
    // reported as null below
  }
  let desk: Record<string, unknown> | null = null;
  try {
    const v = await deskView("all");
    if (v.deployed) {
      desk = {
        orderCount: v.orderCount,
        openOrders: v.orders.filter((o) => o.open).length,
        events: { Posted: v.orders.filter((o) => o.postTx).length, Filled: v.fills.length, Cancelled: v.cancels.length },
        reserves: v.reserves.map((r) => ({ token: r.token, symbol: r.symbol, held: r.held, escrowed: r.escrowed, openCover: r.openCover })),
        logScan: v.scan,
      };
    }
  } catch {
    // left null
  }
  return ok(
    {
      site: BRAND.url,
      chain: { name: CHAIN.name, expectedChainId: CHAIN.id, chainIdFromRpc: chainId, latestBlock: latest, explorer: CHAIN.explorer },
      contracts: {
        [CONTRACT_NAME]: deskLive()
          ? { address: CONTRACTS.desk, deployBlock: CONTRACTS.block, deployTx: CONTRACTS.tx || null, hasCode: code, explorer: `${CHAIN.explorer}/address/${CONTRACTS.desk}?tab=logs` }
          : { address: null, status: "not deployed yet" },
      },
      desk,
      dataSources: {
        swapDecoding: { routers: Object.entries(ROUTERS).map(([a, r]) => ({ address: a, name: r.name })), v4PoolManager: V4_POOL_MANAGER, rpc: "Robinhood Chain JSON-RPC" },
        perpVenue: { api: VENUE_API, endpoints: ["/api/v1/orderBookDetails", "/api/v1/orderBookOrders", "/api/v1/recentTrades"], key: "none (public endpoints)" },
      },
      token: { symbol: BRAND.symbol, address: TOKEN.isLive ? BRAND.ca : null, status: TOKEN.isLive ? "live" : "TBA" },
      source: { repository: hasGithub ? BRAND.github : null },
      commit: process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.NEXT_PUBLIC_COMMIT ?? null,
      readAt: Date.now(),
    },
    10,
  );
}
