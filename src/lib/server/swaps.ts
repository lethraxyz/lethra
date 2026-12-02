import "server-only";
import { decodeAbiParameters, hexToString, type Hex } from "viem";
import { ROUTERS, TOPICS } from "@/config/dex";
import { decodeSwap } from "@/lib/swap/decode";
import { tokenLabel } from "@/lib/swap/symbol";
import { flowsOf, poolSwaps, wethUnwrapped } from "@/lib/swap/logs";
import { jsonish, type SwapSummary, type SwapView, type TokenMeta } from "@/lib/swap/types";
import { memo, rpc, rpcBatch } from "@/lib/server/chainread";
import { RpcError, rpcCapped } from "@/lib/feeds/rpc";

/* Server reads behind /pools: decode one swap by hash, and list the newest swaps sent to a known router. Reads only. */

type RawTx = { hash: string; from: string; to: string | null; value: string; input: string; blockNumber: string | null };
type RawReceipt = { status: string; gasUsed: string; blockNumber: string; logs: { address: string; topics: string[]; data: string; logIndex: string }[] };

const tokenMetaOne = memo<TokenMeta>(6 * 3600_000, async (addr) => {
  const r = await rpcBatch<string>([
    { method: "eth_call", params: [{ to: addr, data: "0x95d89b41", gas: "0x30d40" }, "latest"] },
    { method: "eth_call", params: [{ to: addr, data: "0x313ce567", gas: "0x30d40" }, "latest"] },
  ]);
  let symbol = "";
  const s = r[0];
  if (typeof s === "string" && s.length > 2) {
    try {
      symbol = s.length === 66 ? hexToString(s as Hex, { size: 32 }).replace(/\0+$/, "") : (decodeAbiParameters([{ type: "string" }], s as Hex)[0] as string);
    } catch {
      symbol = "";
    }
  }
  symbol = tokenLabel(addr, symbol);
  const d = r[1];
  const decimals = typeof d === "string" && d.length > 2 ? Number(BigInt(d)) : null;
  return { symbol, decimals: decimals !== null && decimals <= 77 ? decimals : null };
});

export async function tokenMeta(addresses: string[]): Promise<Record<string, TokenMeta>> {
  const out: Record<string, TokenMeta> = {};
  await Promise.all(
    [...new Set(addresses.map((a) => a.toLowerCase()))].slice(0, 12).map(async (a) => {
      if (a === "0x0000000000000000000000000000000000000000") {
        out[a] = { symbol: "ETH", decimals: 18 };
        return;
      }
      out[a] = await tokenMetaOne(a).catch(() => ({ symbol: tokenLabel(a, null), decimals: null }));
    }),
  );
  return out;
}

export const isTxHash = (h: string) => /^0x[0-9a-fA-F]{64}$/.test(h);

export const decodeTx = memo<SwapView | null>(10 * 60_000, async (hash) => {
  const [tx, rc] = await rpcBatch<unknown>([
    { method: "eth_getTransactionByHash", params: [hash] },
    { method: "eth_getTransactionReceipt", params: [hash] },
  ]);
  const t = tx as RawTx | null;
  const r = rc as RawReceipt | null;
  if (!t || !r || !t.blockNumber) return null;
  const block = Number(BigInt(t.blockNumber));
  const b = await rpc<{ timestamp: string } | null>("eth_getBlockByNumber", [t.blockNumber, false]).catch(() => null);
  const decoded = decodeSwap(t.to, t.input as Hex, BigInt(t.value));
  const swaps = poolSwaps(r.logs);
  const flows = flowsOf(r.logs, t.from);
  const addrs = [...decoded.legs.flatMap((l) => l.path), ...decoded.limits.map((l) => l.token), ...flows.map((f) => f.token)];
  return {
    hash: t.hash.toLowerCase(),
    block,
    time: b ? Number(BigInt(b.timestamp)) : null,
    from: t.from.toLowerCase(),
    to: t.to?.toLowerCase() ?? null,
    value: BigInt(t.value).toString(),
    status: r.status === "0x1" ? "success" : "reverted",
    gasUsed: r.gasUsed ? BigInt(r.gasUsed).toString() : null,
    inputBytes: (t.input.length - 2) / 2,
    decoded: jsonish(decoded),
    swaps,
    flows: flows.map((f) => ({ token: f.token, net: f.net.toString(), in: f.in.toString(), out: f.out.toString() })),
    unwrapped: wethUnwrapped(r.logs).toString(),
    tokens: await tokenMeta(addrs),
    readAt: Date.now(),
  };
});

/** How many recent blocks the "latest swaps" list reads (about a few minutes of Robinhood Chain). */
export const RECENT_BLOCKS = 600;

type LogRow = { transactionHash: string; blockNumber: string; logIndex: string };

/** The newest transactions behind Swap events that were sent to a known router, newest first (at most `want`). */
export const recentSwaps = memo<{ head: number; from: number; swaps: SwapSummary[]; scannedTx: number; readAt: number }>(45_000, async () => {
  const head = Number(BigInt(await rpc<string>("eth_blockNumber", [])));
  const from = head - RECENT_BLOCKS;
  const logs = await rpcCapped<LogRow[]>(
    "eth_getLogs",
    [{ fromBlock: `0x${from.toString(16)}`, toBlock: `0x${head.toString(16)}`, topics: [[TOPICS.v2Swap, TOPICS.v3Swap, TOPICS.v4Swap]] }],
    1_800_000,
    () => new RpcError("too large", true),
  );
  const seen = new Set<string>();
  const hashes: { h: string; block: number }[] = [];
  for (const l of [...logs].sort((a, b) => Number(BigInt(b.blockNumber) - BigInt(a.blockNumber)) || Number(BigInt(b.logIndex) - BigInt(a.logIndex)))) {
    if (seen.has(l.transactionHash)) continue;
    seen.add(l.transactionHash);
    hashes.push({ h: l.transactionHash, block: Number(BigInt(l.blockNumber)) });
  }
  const swaps: SwapSummary[] = [];
  let scannedTx = 0;
  for (let i = 0; i < hashes.length && i < 120 && swaps.length < 8; i += 20) {
    const part = hashes.slice(i, i + 20);
    scannedTx += part.length;
    const txs = await rpcBatch<RawTx>(part.map((x) => ({ method: "eth_getTransactionByHash", params: [x.h] })));
    txs.forEach((t, k) => {
      if (!t || !t.to || swaps.length >= 8) return;
      const r = ROUTERS[t.to.toLowerCase()];
      if (!r) return;
      const d = decodeSwap(t.to, t.input as Hex, BigInt(t.value));
      if (d.legs.length === 0) return;
      swaps.push({ hash: t.hash.toLowerCase(), block: part[k].block, router: r.name, fn: d.fn, path: [...new Set(d.legs.flatMap((l) => l.path))], symbols: [] });
    });
  }
  const meta = await tokenMeta(swaps.flatMap((s) => s.path));
  for (const s of swaps) s.symbols = s.path.map((a) => tokenLabel(a, meta[a]?.symbol));
  return { head, from, swaps, scannedTx, readAt: Date.now() };
});
