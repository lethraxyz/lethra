import { USDG, WETH, WETH_USDG_V2_PAIR } from "@/config/dex";

/*
 * The Spot form's preset limit follows the live market instead of a fixed number: first the Uniswap V2 WETH/USDG pair's
 * reserves (read with the site's chain snapshot), then the Chainlink ETH/USD feed (USDG counted as one dollar), and when
 * neither can be read the field stays empty and the form says so.
 */

export type PoolPrice = { price: number; pool: string; block: number | null };

/** USDG per WETH from a getReserves() result of the V2 pair (token0 WETH, token1 USDG). Null when unreadable or empty. */
export function pairPrice(raw: unknown, block: number | null): PoolPrice | null {
  if (typeof raw !== "string" || !/^0x[0-9a-fA-F]{192}$/.test(raw)) return null;
  const r0 = BigInt(`0x${raw.slice(2, 66)}`);
  const r1 = BigInt(`0x${raw.slice(66, 130)}`);
  if (r0 === 0n || r1 === 0n) return null;
  const [weth, usdg] = WETH_USDG_V2_PAIR.token0 === WETH.address ? [r0, r1] : [r1, r0];
  // usdg / 10^6 per (weth / 10^18), kept in integers to 1e-6 before the final division.
  const micro = (usdg * 10n ** BigInt(WETH.decimals) * 1_000_000n) / (weth * 10n ** BigInt(USDG.decimals));
  const price = Number(micro) / 1e6;
  return Number.isFinite(price) && price > 0 ? { price, pool: WETH_USDG_V2_PAIR.address, block } : null;
}

export type Preset = { limit: string; source: "pool" | "feed" | "none"; text: string };

const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 });

/** The preset limit (whole USDG, rounded to the nearest unit) and one line that says where it came from. */
export function presetLimit(snap: { wethUsdg?: PoolPrice | null; ethUsd?: { price: number } | null } | null): Preset {
  const pool = snap?.wethUsdg;
  if (pool && pool.price > 0) {
    return {
      limit: String(Math.round(pool.price)),
      source: "pool",
      text: `preset limit from the Uniswap V2 WETH/USDG pool: ${fmt(pool.price)} USDG per WETH${pool.block ? ` at block ${pool.block.toLocaleString("en-US")}` : ""}`,
    };
  }
  const feed = snap?.ethUsd;
  if (feed && feed.price > 0) {
    return {
      limit: String(Math.round(feed.price)),
      source: "feed",
      text: `the pool could not be read; preset limit from the Chainlink ETH/USD feed (${fmt(feed.price)}), counting 1 USDG as 1 USD`,
    };
  }
  return { limit: "", source: "none", text: "no live price could be read (pool or feed): type your own limit" };
}
