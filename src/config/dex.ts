/*
 * Robinhood Chain (4663) contracts Lethra reads. Each address was checked on chain through the official RPC on 1 Dec 2026;
 * the check is on its line. None of them is a Lethra contract and none is a partner: they are public contracts whose
 * transactions the Pools page decodes.
 */

export type TokenRef = { address: `0x${string}`; symbol: string; decimals: number };

/** Wrapped ether: symbol() "WETH", 18 decimals (Uniswap V2 router WETH() and SwapRouter02 WETH9() both return it). */
export const WETH: TokenRef = { address: "0x0bd7d308f8e1639fab988df18a8011f41eacad73", symbol: "WETH", decimals: 18 };
/** Global Dollar: symbol() "USDG", 6 decimals, ERC-1967 proxy. Many lookalikes use the same symbol; only this address is USDG here. */
export const USDG: TokenRef = { address: "0x5fc5360d0400a0fd4f2af552add042d716f1d168", symbol: "USDG", decimals: 6 };

/** The default pair of the sealed desk: base WETH, quote USDG. The contract itself accepts any ERC-20 pair. */
export const DEFAULT_PAIR = { base: WETH, quote: USDG } as const;

/**
 * Uniswap V2 WETH/USDG pair: factory getPair(WETH, USDG) returns it; token0() = WETH, token1() = USDG. Checked on chain
 * 2 Dec 2026 (reserves ≈ 95.6 WETH / 160,617 USDG). The Spot form takes its preset limit from this pair's reserves.
 */
export const WETH_USDG_V2_PAIR = { address: "0x8803c117ccae7b5146297876c2a25df135141c4d", token0: WETH.address, token1: USDG.address } as const;

/** Uniswap V2 factory (13,859 bytes of code; V2 router factory() returns it). */
export const UNISWAP_V2_FACTORY = "0x8bceaa40b9acdfaedf85adf4ff01f5ad6517937f";
/** Uniswap V3 factory (24,535 bytes; SwapRouter02 factory() returns it). */
export const UNISWAP_V3_FACTORY = "0x1f7d7550b1b028f7571e69a784071f0205fd2efa";
/** v4 PoolManager (24,009 bytes; both universal routers below answer poolManager() with it). Emits every v4 Swap. */
export const V4_POOL_MANAGER = "0x8366a39cc670b4001a1121b8f6a443a643e40951";
/** Pons V2 launchpad factory (24,177 bytes). */
export const PONS_FACTORY = "0x7ed598bcef8bd9edd8c97a195c6d13f40801ec7e";

export type RouterKind = "v2" | "swaprouter02" | "universal";

/**
 * Routers whose calldata the Pools page decodes field by field. Found 1 Dec 2026 by sampling the transactions behind the
 * latest Swap events on Robinhood Chain and probing each target with view calls (factory(), WETH(), WETH9(), poolManager()).
 */
export const ROUTERS: Record<string, { name: string; kind: RouterKind; proof: string }> = {
  "0x89e5db8b5aa49aa85ac63f691524311aeb649eba": { name: "Uniswap V2 Router", kind: "v2", proof: "factory() = V2 factory 0x8bce…937f, WETH() = WETH" },
  "0xcaf681a66d020601342297493863e78c959e5cb2": { name: "Uniswap SwapRouter02", kind: "swaprouter02", proof: "factory() = V3 factory 0x1f7d…2efa, factoryV2() = 0x8bce…937f, WETH9() = WETH" },
  "0x53bf6b0684ec7ef91e1387da3d1a1769bc5a6f77": { name: "Universal Router (v4 PoolManager 0x8366…0951)", kind: "universal", proof: "poolManager() = 0x8366…0951" },
  "0x8876789976decbfcbbbe364623c63652db8c0904": { name: "Pons Universal Router", kind: "universal", proof: "poolManager() = 0x8366…0951; used by the Pons V2 launchpad" },
};

/** Chainlink ETH / USD standard proxy on Robinhood Chain, 8 decimals (description() "ETH / USD"). */
export const ETH_USD_FEED = "0x78f3556b67e17df817d51ef5a990cdaf09e8d3a9";

/** Multicall3 at its usual address (code present on Robinhood Chain). */
export const MULTICALL3 = "0xcA11bde05977b3631167028862bE2a173976CA11";

/** Event topics the Pools page reads. */
export const TOPICS = {
  transfer: "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef",
  v2Swap: "0xd78ad95fa46c994b6551d0da85fc275fe613ce37657fb8d5e3d130840159d822",
  v3Swap: "0xc42079f94a6350d7e6235f29174924f928cc2ac818eb64fed8004e115fbcca67",
  v4Swap: "0x40e9cecb9f5f1f1c5b9c97dec2917b7ee92e57ba5563708daca94dd84ad7112f",
  wethDeposit: "0xe1fffcc4923d04b559f4d29a8bfc6cda04eb5b0d3c460751c2402c5c5cc9109c",
  wethWithdrawal: "0x7fcf532c15f0a6db0bd6d0e038bea71d30d808c7d98cb3bf7268a95bf5081b65",
} as const;
