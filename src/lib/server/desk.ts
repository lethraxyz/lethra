import "server-only";
import { decodeEventLog, decodeFunctionResult, encodeFunctionData, type Hex } from "viem";
import { CONTRACTS, deskLive } from "@/config/contracts";
import { DESK_ABI, ERC20_ABI } from "@/lib/abi";
import { logReader, memo, multicall, rpc } from "@/lib/server/chainread";
import { scanBack } from "@/lib/logscan";
import { tokenMeta } from "@/lib/server/swaps";
import { tokenLabel } from "@/lib/swap/symbol";
import type { DeskCancel, DeskFill, DeskOrder, DeskView, Reserve } from "@/lib/desk/types";

/* Reads LethraSealedDesk: every event since deployment (whole history, gaps reported), each order's live state, and the reserves. */

const MAX_ORDERS = 300;

export const deskView = memo<DeskView>(12_000, async () => {
  if (!deskLive()) return { deployed: false, reason: "LethraSealedDesk is not deployed yet.", readAt: Date.now() };
  const desk = CONTRACTS.desk.toLowerCase();
  const head = Number(BigInt(await rpc<string>("eth_blockNumber", [])));
  const scan = await scanBack(logReader({ address: desk, topics: [] }), Math.max(0, CONTRACTS.block), head, { maxCalls: 40, span: 2_000_000 });
  const posted = new Map<number, { tx: string; block: number; baseCover: bigint; quoteCover: bigint }>();
  const fills: DeskFill[] = [];
  const cancels: DeskCancel[] = [];
  for (const l of scan.logs) {
    try {
      const ev = decodeEventLog({ abi: DESK_ABI, data: l.data as Hex, topics: l.topics as [Hex, ...Hex[]] }) as unknown as { eventName: string; args: Record<string, unknown> };
      const a = ev.args;
      const block = Number(BigInt(l.blockNumber));
      if (ev.eventName === "Posted") posted.set(Number(a.id), { tx: l.transactionHash, block, baseCover: a.baseCover as bigint, quoteCover: a.quoteCover as bigint });
      else if (ev.eventName === "Filled")
        fills.push({
          id: Number(a.id),
          taker: String(a.taker).toLowerCase(),
          leaf: String(a.leaf),
          fillNo: Number(a.fillNo),
          side: Number(a.side) as 0 | 1,
          amount: String(a.amount),
          price: String(a.price),
          quoteAmount: String(a.quoteAmount),
          sliceFilled: String(a.sliceFilled),
          sliceAmount: String(a.sliceAmount),
          tx: l.transactionHash,
          block,
        });
      else if (ev.eventName === "Cancelled") cancels.push({ id: Number(a.id), owner: String(a.owner).toLowerCase(), baseReturned: String(a.baseReturned), quoteReturned: String(a.quoteReturned), tx: l.transactionHash, block });
    } catch {
      // not one of ours
    }
  }
  const countRaw = await rpc<string>("eth_call", [{ to: desk, data: encodeFunctionData({ abi: DESK_ABI, functionName: "orderCount" }) }, "latest"]);
  const orderCount = Number(BigInt(countRaw));
  const ids = Array.from({ length: Math.min(orderCount, MAX_ORDERS) }, (_, i) => orderCount - i);
  const raws = await multicall(ids.map((id) => ({ to: desk, data: encodeFunctionData({ abi: DESK_ABI, functionName: "getOrder", args: [BigInt(id)] }) })));
  const orders: DeskOrder[] = [];
  raws.forEach((raw, k) => {
    if (!raw) return;
    try {
      const o = decodeFunctionResult({ abi: DESK_ABI, functionName: "getOrder", data: raw as Hex }) as Record<string, unknown>;
      const id = ids[k];
      const p = posted.get(id);
      orders.push({
        id,
        owner: String(o.owner).toLowerCase(),
        base: String(o.base).toLowerCase(),
        quote: String(o.quote).toLowerCase(),
        baseCover: String(o.baseCover),
        quoteCover: String(o.quoteCover),
        postedBase: p ? p.baseCover.toString() : "",
        postedQuote: p ? p.quoteCover.toString() : "",
        root: String(o.root),
        termsHash: String(o.termsHash),
        expiry: Number(o.expiry),
        open: Boolean(o.open),
        fills: Number(o.fills),
        postTx: p?.tx ?? null,
        postBlock: p?.block ?? null,
      });
    } catch {
      // skipped
    }
  });
  const tokens = [...new Set(orders.flatMap((o) => [o.base, o.quote]))].slice(0, 12);
  const meta = await tokenMeta(tokens);
  const calls = tokens.flatMap((t) => [
    { to: t, data: encodeFunctionData({ abi: ERC20_ABI, functionName: "balanceOf", args: [desk as Hex] }) },
    { to: desk, data: encodeFunctionData({ abi: DESK_ABI, functionName: "escrowed", args: [t as Hex] }) },
  ]);
  const r = await multicall(calls);
  const reserves: Reserve[] = tokens.map((t, i) => {
    const openCover = orders.filter((o) => o.open).reduce((s, o) => s + (o.base === t ? BigInt(o.baseCover) : 0n) + (o.quote === t ? BigInt(o.quoteCover) : 0n), 0n);
    const held = r[2 * i];
    const esc = r[2 * i + 1];
    return { token: t, symbol: tokenLabel(t, meta[t]?.symbol), decimals: meta[t]?.decimals ?? null, held: held ? BigInt(held).toString() : null, escrowed: esc ? BigInt(esc).toString() : null, openCover: openCover.toString() };
  });
  return {
    deployed: true,
    address: desk,
    deployBlock: CONTRACTS.block,
    head,
    orderCount,
    orders,
    fills: fills.sort((a, b) => b.block - a.block || b.fillNo - a.fillNo),
    cancels,
    reserves,
    tokens: meta,
    scan: { fromBlock: scan.fromBlock, toBlock: scan.toBlock, gaps: scan.gaps, stopped: scan.stopped },
    readAt: Date.now(),
  };
});
