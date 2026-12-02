import { shortAddress } from "@/config/brand";
import { rawText } from "@/lib/format";
import { priceToHuman, quoteFor, SIDE_SELL } from "@/lib/desk/slices";
import type { SealedOrder } from "@/lib/desk/order";
import { hidden, shown, type VisReport, type VisRow, type VisStage } from "@/lib/vis";

/*
 * Visibility of a Lethra sealed order, computed from the order the trader's browser holds (every value below is read from it,
 * nothing is assumed): before signing, once post() is broadcast, once it is in a block, and after `filled` base units have
 * traded. Fills consume slices in the order the trader lists them; a slice that is touched shows its full terms on chain,
 * because the counterparty's fill() calldata carries the slice.
 */

export type FillPlan = { index: number; amount: bigint; sliceAmount: bigint; price: bigint }[];

/** Which slices a fill of `filled` base units touches, slice by slice in listed order. */
export function planFills(o: SealedOrder, filled: bigint): FillPlan {
  const plan: FillPlan = [];
  let left = filled;
  o.slices.forEach((s, index) => {
    if (left <= 0n) return;
    const amt = BigInt(s.amount);
    const take = left < amt ? left : amt;
    plan.push({ index, amount: take, sliceAmount: amt, price: BigInt(s.price) });
    left -= take;
  });
  return plan;
}

export function deskReport(o: SealedOrder, filled: bigint, owner?: string): VisReport {
  const b = o.base;
  const q = o.quote;
  const sideWord = o.side === SIDE_SELL ? `Sell ${b.symbol} for ${q.symbol}` : `Buy ${b.symbol} with ${q.symbol}`;
  const size = BigInt(o.size);
  const amt = (v: bigint) => `${rawText(v, b.decimals, 6)} ${b.symbol}`;
  const qAmt = (v: bigint) => `${rawText(v, q.decimals, 4)} ${q.symbol}`;
  const px = (v: bigint) => `${priceToHuman(v, q.decimals, 4)} ${q.symbol}`;
  const bCover = BigInt(o.baseCover);
  const qCover = BigInt(o.quoteCover);
  const sideHidden = bCover > 0n && qCover > 0n;
  const who = owner ? shortAddress(owner) : "your address";
  const plan = planFills(o, filled > size ? size : filled);
  const filledNow = plan.reduce((a, p) => a + p.amount, 0n);
  const touchedTotal = plan.reduce((a, p) => a + p.sliceAmount, 0n);
  const unit = 10n ** BigInt(b.decimals);
  const coverLeftBase = o.side === SIDE_SELL ? bCover - filledNow : bCover;
  const paid = plan.reduce((a, p) => a + quoteFor(p.amount, p.price, unit, o.side !== SIDE_SELL), 0n);
  const coverLeftQuote = o.side === SIDE_SELL ? qCover : qCover - paid;

  const you = shown;
  const coverText = `${amt(bCover)} + ${qAmt(qCover)}`;
  const sideOnChain = sideHidden
    ? hidden("Both tokens are covered, so the side does not show")
    : shown(`${o.side === SIDE_SELL ? "Sell" : "Buy"}: only ${o.side === SIDE_SELL ? b.symbol : q.symbol} is covered`);
  // Lower-case only the leading words: token symbols keep their case ("0.6 WETH", not "0.6 weth").
  const boundTail = o.side === SIDE_SELL ? `most ${amt(bCover)} (the base cover)` : `most what ${qAmt(qCover)} buys at the limit`;
  const sizeBound = `At ${boundTail}`;

  const base: VisRow[] = [
    { field: "Side", cells: [you(sideWord), hidden(), hidden()] },
    { field: "Total size", cells: [you(amt(size)), hidden(), hidden()] },
    { field: "Limit price", cells: [you(px(BigInt(o.limit))), hidden(), hidden()] },
    { field: "Number of slices", cells: [you(`${o.slices.length} (tree of 8 leaves)`), hidden(), hidden()] },
    { field: "Cover escrowed", cells: [you(coverText), hidden(), hidden()] },
    { field: "Tokens", cells: [you(`${b.symbol} / ${q.symbol}`), hidden(), hidden()] },
    { field: "Your address", cells: [you(who), hidden(), hidden()] },
    { field: "Expiry", cells: [you(new Date(o.expiry * 1000).toISOString().slice(0, 16).replace("T", " ") + " UTC"), hidden(), hidden()] },
  ];
  const draft: VisStage = {
    key: "draft",
    label: "Before you sign",
    when: "Built in this browser. Nothing has left it.",
    rows: base,
  };

  const onChain = (rpcOnly: boolean): VisRow[] => {
    const both = (s: ReturnType<typeof shown>) => [s, s] as const;
    const [m1, p1] = both(sideOnChain);
    const pub = (s: ReturnType<typeof shown>) => (rpcOnly ? hidden("Not yet: the transaction is not in a block") : s);
    return [
      { field: "Side", cells: [you(sideWord), m1, pub(p1)] },
      { field: "Total size", cells: [you(amt(size)), hidden(sizeBound), pub(hidden(sizeBound))] },
      { field: "Limit price", cells: [you(px(BigInt(o.limit))), hidden("Only a hash of it"), pub(hidden("Only a hash of it"))] },
      { field: "Number of slices", cells: [you(`${o.slices.length}`), hidden("8 leaves under one root; real ones look like padding"), pub(hidden("8 leaves under one root"))] },
      { field: "Cover escrowed", cells: [you(coverText), shown(coverText), pub(shown(coverText))] },
      { field: "Tokens", cells: [you(`${b.symbol} / ${q.symbol}`), shown(`${b.symbol} / ${q.symbol}`), pub(shown(`${b.symbol} / ${q.symbol}`))] },
      { field: "Your address", cells: [you(who), shown(`${who} (sender of post())`), pub(shown(who))] },
      { field: "Expiry", cells: [you("as set"), shown("In the calldata"), pub(shown("In the event"))] },
    ];
  };
  const broadcast: VisStage = {
    key: "broadcast",
    label: "Broadcast",
    when: "post() sent to your wallet's RPC provider and the chain's sequencer. Robinhood Chain has no public pending pool we could read; they hold it until it is in a block.",
    rows: onChain(true),
  };
  const included: VisStage = {
    key: "included",
    label: "In a block",
    when: "The Posted event and the two cover transfers are public.",
    rows: onChain(false),
  };

  const fillRows: VisRow[] = [
    {
      field: "Side",
      cells: [
        you(sideWord),
        plan.length > 0 ? shown(sideWord) : sideOnChain,
        plan.length > 0 ? shown(`${sideWord} (every fill carries the slice's side)`) : sideOnChain,
      ],
    },
    ...onChain(false).filter((r) => !["Side", "Total size", "Number of slices"].includes(r.field)),
    {
      field: "Filled so far",
      cells: [you(amt(filledNow)), shown(`${amt(filledNow)} (each counterparty sees its own fills)`), filledNow > 0n ? shown(amt(filledNow)) : hidden("No fill yet")],
    },
    ...plan.map(
      (p, k): VisRow => ({
        field: `Slice touched #${k + 1}`,
        cells: [
          you(`${amt(p.amount)} of ${amt(p.sliceAmount)} at ${px(p.price)}`),
          shown(`Its ticket holder: ${amt(p.sliceAmount)} at ${px(p.price)}`),
          shown(`${amt(p.sliceAmount)} at ${px(p.price)} (in fill() calldata and the Filled event)`),
        ],
      }),
    ),
    {
      field: "Total size",
      cells: [
        you(amt(size)),
        hidden(`A counterparty knows only the slices it was given`),
        filledNow >= size && touchedTotal === size ? shown(`${amt(size)} (every slice was touched)`) : hidden(`At least ${amt(touchedTotal)}; at ${boundTail}`),
      ],
    },
    {
      field: "Remaining",
      cells: [
        you(amt(size - filledNow)),
        hidden("Not visible"),
        size - filledNow === 0n ? shown("0") : hidden(`Hidden. Cover still escrowed: ${amt(coverLeftBase)} + ${qAmt(coverLeftQuote)}`),
      ],
    },
  ];
  const fill: VisStage = {
    key: "filled",
    label: filledNow > 0n ? `After ${amt(filledNow)} filled` : "After fills",
    when: filledNow > 0n ? `${plan.length} slice${plan.length === 1 ? "" : "s"} touched. Untouched slices stay sealed.` : "Move the slider to fill part of the order.",
    rows: fillRows,
  };
  return {
    columns: ["You (this browser)", "Counterparty with a ticket / your RPC", "Public (chain readers)"],
    stages: [draft, broadcast, included, fill],
    source: `Computed from this order's own slices, covers and root (${o.root.slice(0, 10)}…).`,
  };
}
