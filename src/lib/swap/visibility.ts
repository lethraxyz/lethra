import { shortAddress } from "@/config/brand";
import { rawText } from "@/lib/format";
import { recipientWord } from "@/lib/swap/decode";
import { tokenLabel } from "@/lib/swap/symbol";
import type { SwapView } from "@/lib/swap/types";
import { hidden, shown, type VisReport, type VisRow, type Seen } from "@/lib/vis";

/*
 * Visibility of one real AMM swap, from its own calldata and logs. A swap carries everything in the open: once it is
 * broadcast, the RPC provider and the sequencer hold the full signed transaction; once it is in a block, everyone does.
 */

export type SwapFacts = {
  sender: string;
  router: string;
  fn: string;
  direction: string;
  amountIn: string;
  limit: string;
  tolerance: string | null;
  recipient: string;
  deadline: string;
  executed: string;
  price: string | null;
};

const sym = (v: SwapView, a: string) => tokenLabel(a, v.tokens[a.toLowerCase()]?.symbol);
const dec = (v: SwapView, a: string) => v.tokens[a.toLowerCase()]?.decimals ?? null;
/** Universal Router's CONTRACT_BALANCE marker (1 << 255): "whatever the router holds at this step". */
const CONTRACT_BALANCE = (1n << 255n).toString();
const amt = (v: SwapView, a: string, raw: string | undefined) =>
  raw === undefined ? "—" : raw === CONTRACT_BALANCE ? `all ${sym(v, a)} the router holds at that step` : `${rawText(raw, dec(v, a), 6)} ${sym(v, a)}`;

/** Plain facts of the swap, each read from the calldata or the logs. */
export function swapFacts(v: SwapView): SwapFacts {
  const d = v.decoded;
  const first = d.legs[0];
  const last = d.legs[d.legs.length - 1];
  const tokenIn = first?.path[0];
  const tokenOut = last?.path[last.path.length - 1];
  const nativeIn = Boolean(first?.nativeIn) || BigInt(v.value) > 0n;
  const inSym = tokenIn ? (nativeIn && BigInt(v.value) > 0n ? "ETH" : sym(v, tokenIn)) : "unknown token";
  const outSym = tokenOut ? (last?.nativeOut ? "ETH" : sym(v, tokenOut)) : "unknown token";
  const direction = first ? `${inSym} → ${outSym}${d.legs.length > 1 || (first.path.length > 2) ? ` (${Math.max(d.legs.length, first.path.length - 1)} hops)` : ""}` : "Not decoded";

  let amountIn = "—";
  let limit = "—";
  if (first && tokenIn) {
    if (first.exact === "in") amountIn = `${amt(v, tokenIn, first.amountIn)} (exact)`;
    else amountIn = `up to ${amt(v, tokenIn, first.amountInMax)}`;
  }
  if (last && tokenOut) {
    if (last.exact === "in" && last.amountOutMin !== undefined) limit = `at least ${amt(v, tokenOut, last.amountOutMin)}`;
    else if (last.exact === "out" && last.amountOut !== undefined) limit = `exactly ${amt(v, tokenOut, last.amountOut)}`;
  }
  const settle = d.limits.find((l) => l.kind === "settle-max");
  const take = d.limits.find((l) => l.kind === "take-min" || l.kind === "sweep-min" || l.kind === "unwrap-min");
  if (limit === "—" && take) limit = `at least ${amt(v, take.token === "0x0000000000000000000000000000000000000000" ? "0x0000000000000000000000000000000000000000" : take.token, take.amount)}`;
  if (amountIn === "—" && settle) amountIn = `up to ${amt(v, settle.token, settle.amount)}`;

  // Executed amounts from the sender's own transfers (plus ETH sent with the call, plus WETH unwrapped for it).
  const outFlow = v.flows.filter((f) => BigInt(f.net) < 0n);
  const inFlow = v.flows.filter((f) => BigInt(f.net) > 0n);
  const paid = [...outFlow.map((f) => amt(v, f.token, (-BigInt(f.net)).toString())), ...(BigInt(v.value) > 0n ? [`${rawText(v.value, 18, 6)} ETH`] : [])];
  const got = [...inFlow.map((f) => amt(v, f.token, f.net)), ...(BigInt(v.unwrapped) > 0n && inFlow.length === 0 ? [`${rawText(v.unwrapped, 18, 6)} ETH (unwrapped by the router)`] : [])];
  const executed = paid.length || got.length ? `paid ${paid.join(" + ") || "—"}, received ${got.join(" + ") || "—"}` : "No transfer to or from the sender in the logs";

  // Tolerance: how far the limit sat below what actually arrived (exact-in) — the slippage setting, made public.
  let tolerance: string | null = null;
  if (last?.exact === "in" && last.amountOutMin !== undefined && tokenOut) {
    const recv = v.flows.find((f) => f.token === tokenOut.toLowerCase() && BigInt(f.net) > 0n);
    const got2 = recv ? BigInt(recv.net) : tokenOut.toLowerCase() === "0x0bd7d308f8e1639fab988df18a8011f41eacad73" && BigInt(v.unwrapped) > 0n ? BigInt(v.unwrapped) : 0n;
    const min = BigInt(last.amountOutMin);
    if (got2 > 0n && min > 0n && min <= got2) tolerance = `${(Number(((got2 - min) * 1_000_000n) / got2) / 10_000).toFixed(2)}% below what arrived`;
    else if (min === 0n) tolerance = "No minimum: any price was accepted";
  }
  let price: string | null = null;
  const pIn = outFlow[0];
  const pOut = inFlow[0];
  if (pIn && pOut && dec(v, pIn.token) !== null && dec(v, pOut.token) !== null) {
    const a = Number(-BigInt(pIn.net)) / 10 ** dec(v, pIn.token)!;
    const b = Number(BigInt(pOut.net)) / 10 ** dec(v, pOut.token)!;
    if (a > 0 && b > 0) price = `${(a / b).toPrecision(6)} ${sym(v, pIn.token)} per ${sym(v, pOut.token)}`;
  }
  const rcp = last?.recipient ?? take?.recipient;
  return {
    sender: v.from,
    router: d.router ? `${d.router.name} (${shortAddress(d.router.address)})` : `Unknown contract ${v.to ? shortAddress(v.to) : "—"}`,
    fn: `${d.fn} (${d.selector})`,
    direction,
    amountIn,
    limit,
    tolerance,
    recipient: rcp
      ? recipientWord(rcp) === rcp
        ? shortAddress(rcp)
        : recipientWord(rcp)!
      : d.limits.some((l) => l.kind === "take-min")
        ? "the sender (the v4 take pays the caller)"
        : "—",
    deadline: d.deadline ? new Date(Number(d.deadline) * 1000).toISOString().slice(0, 19).replace("T", " ") + " UTC" : d.router ? "none in the calldata" : "—",
    executed,
    price,
  };
}

export function swapReport(v: SwapView): VisReport {
  const f = swapFacts(v);
  const row = (field: string, value: string, opts: { executed?: boolean } = {}): VisRow => ({ field, cells: [shown(value), opts.executed ? hidden("Known only after execution") : shown(value), shown(value)] });
  const notYet = (s: Seen): Seen => (s.shown ? hidden("Not yet: not in a block") : s);
  const calldataRows: VisRow[] = [
    row("Sender", shortAddress(f.sender)),
    row("Router and function", `${f.router}, ${f.fn}`),
    row("Direction", f.direction),
    row("Full input amount", f.amountIn),
    row("Your limit (minimum out)", f.limit),
    row("Recipient", f.recipient),
    row("Deadline", f.deadline),
  ];
  const executedRows: VisRow[] = [
    { field: "What moved", cells: [shown(f.executed), hidden("Known only after execution"), shown(f.executed)] },
    { field: "Execution price", cells: [shown(f.price ?? "—"), hidden("Known only after execution"), shown(f.price ?? "—")] },
    { field: "Slippage setting (limit vs result)", cells: [shown(f.tolerance ?? "—"), hidden("Inferred after execution"), f.tolerance ? shown(f.tolerance) : hidden("Not inferable")] },
  ];
  return {
    columns: ["Trader (wallet + the app that built it)", "RPC provider and sequencer", "Public (chain readers)"],
    stages: [
      {
        key: "draft",
        label: "Before you sign",
        when: "The calldata exists in your wallet and in the app or aggregator that built it.",
        rows: calldataRows.map((r) => ({ field: r.field, cells: [r.cells[0], hidden(), hidden()] })),
      },
      {
        key: "broadcast",
        label: "Broadcast",
        when: "Your wallet sends the signed transaction to its RPC provider, which passes it to the sequencer. Every calldata field travels with it.",
        rows: [...calldataRows.map((r) => ({ field: r.field, cells: [r.cells[0], r.cells[1], notYet(r.cells[2])] as VisRow["cells"] })), ...executedRows.map((r) => ({ field: r.field, cells: [hidden("Not yet"), r.cells[1], hidden("Not yet")] as VisRow["cells"] }))],
      },
      {
        key: "included",
        label: "In a block",
        when: `Block ${v.block.toLocaleString("en-US")}. The transaction, its calldata and its logs are public for good.`,
        rows: [...calldataRows, ...executedRows],
      },
    ],
    source: `Decoded from transaction ${v.hash.slice(0, 10)}… (${v.inputBytes} bytes of calldata, ${v.swaps.length} pool swap event${v.swaps.length === 1 ? "" : "s"}).`,
  };
}
