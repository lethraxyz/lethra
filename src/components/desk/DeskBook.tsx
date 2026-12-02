"use client";

import { useMemo, useState } from "react";
import { CHAIN, explorerTx, shortAddress } from "@/config/brand";
import { deskLive } from "@/config/contracts";
import { priceToHuman } from "@/lib/desk/slices";
import type { DeskView, DeskOrder, DeskFill } from "@/lib/desk/types";
import { rawText } from "@/lib/format";
import { useJson } from "@/lib/useJson";
import { hidden, shown, type VisReport } from "@/lib/vis";
import { VisTable } from "@/components/vis/VisTable";

/*
 * The desk as anyone sees it: every order's public face (covers, expiry, fills) from the chain, and for one order a slider
 * over its real fills showing what the public could read after each one.
 */
export function DeskBook() {
  const v = useJson<DeskView>(deskLive() ? "/api/desk" : null, 20_000);
  const [pick, setPick] = useState<number | null>(null);
  const d = v.data && v.data.deployed ? v.data : null;
  const order = d ? (d.orders.find((o) => o.id === pick) ?? d.orders[0]) : null;
  return (
    <section className="ed" aria-label="The desk as the public sees it" data-testid="desk-book">
      <div className="bar">
        <span className="tab" aria-selected="true"><i /><span className="nm">public book</span> desk.log</span>
        <span className="right">{d ? `${d.orderCount} order(s) · head ${d.head.toLocaleString("en-US")}` : ""}</span>
      </div>
      <div className="p-5 md:p-7">
        {!deskLive() ? (
          <p className="body m-0">No orders yet: the desk contract is not deployed. Once it is, every posted order appears here with only what the chain holds about it.</p>
        ) : v.error ? (
          <p className="note bad">{v.error}</p>
        ) : !d ? (
          <p className="cm m-0">// reading the desk&apos;s events…</p>
        ) : d.orders.length === 0 ? (
          <p className="body m-0">The desk is live and holds no orders yet.</p>
        ) : (
          <div className="grid grid-cols-1 gap-8">
            <div className="scroll-x">
              <table className="tbl">
                <thead>
                  <tr><th>id</th><th>owner</th><th className="num">base cover</th><th className="num">quote cover</th><th className="num">fills</th><th>expiry UTC</th><th>state</th></tr>
                </thead>
                <tbody>
                  {d.orders.slice(0, 30).map((o) => (
                    <tr key={o.id} onClick={() => setPick(o.id)} className={`cursor-pointer hover:bg-[var(--panel)] ${order?.id === o.id ? "bg-[var(--panel)]" : ""}`}>
                      <td className="mono">#{o.id}</td>
                      <td className="mono text-[12px]">{shortAddress(o.owner)}</td>
                      <td className="num">{rawText(o.baseCover, d.tokens[o.base]?.decimals ?? 18, 5)} {d.tokens[o.base]?.symbol}</td>
                      <td className="num">{rawText(o.quoteCover, d.tokens[o.quote]?.decimals ?? 6, 5)} {d.tokens[o.quote]?.symbol}</td>
                      <td className="num">{o.fills}</td>
                      <td className="mono text-[12px]">{new Date(o.expiry * 1000).toISOString().slice(0, 16).replace("T", " ")}</td>
                      <td>{o.open ? <span className="tag live">open</span> : <span className="tag">closed</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {order ? <PublicHistory o={order} fills={d.fills.filter((f) => f.id === order.id).sort((a, b) => a.fillNo - b.fillNo)} tokens={d.tokens} /> : null}
            {d.scan.gaps.length ? <p className="cm sm">// blocks not read (RPC refused): {d.scan.gaps.map(([a, b]) => `${a}–${b}`).join(", ")}</p> : null}
          </div>
        )}
      </div>
    </section>
  );
}

function PublicHistory({ o, fills, tokens }: { o: DeskOrder; fills: DeskFill[]; tokens: Record<string, { symbol: string; decimals: number | null }> }) {
  const [j, setJ] = useState(fills.length);
  const b = useMemo(() => tokens[o.base] ?? { symbol: "base", decimals: 18 }, [tokens, o.base]);
  const q = useMemo(() => tokens[o.quote] ?? { symbol: "quote", decimals: 6 }, [tokens, o.quote]);
  const report: VisReport = useMemo(() => {
    const seen = fills.slice(0, j);
    const sum = seen.reduce((a, f) => a + BigInt(f.amount), 0n);
    const slices = new Map<string, DeskFill>();
    for (const f of seen) slices.set(f.leaf, f);
    const touched = [...slices.values()].reduce((a, f) => a + BigInt(f.sliceAmount), 0n);
    const amt = (v: bigint | string) => `${rawText(v, b.decimals, 6)} ${b.symbol}`;
    const ownerOnly = hidden("Only in the owner's browser");
    return {
      columns: ["Owner", "Counterparties (their own slices)", "Public (chain readers)"],
      stages: [
        {
          key: "now",
          label: j === 0 ? "Posted, no fill yet" : `After fill ${j} of ${fills.length}`,
          when: j === 0 ? "Only the Posted event and the covers are public." : `Fill ${j} was in block ${seen[j - 1].block.toLocaleString("en-US")}.`,
          rows: [
            { field: "Covers posted", cells: [shown("as posted"), shown(`${amt(o.postedBase || o.baseCover)} + ${rawText(o.postedQuote || o.quoteCover, q.decimals, 5)} ${q.symbol}`), shown(`${amt(o.postedBase || o.baseCover)} + ${rawText(o.postedQuote || o.quoteCover, q.decimals, 5)} ${q.symbol}`)] },
            { field: "Total size", cells: [shown("known to the owner"), ownerOnly, touched > 0n ? hidden(`At least ${amt(touched)} (slices touched so far)`) : hidden("Bounded only by the cover")] },
            { field: "Limit price", cells: [shown("known to the owner"), ownerOnly, hidden("Only a hash of it")] },
            { field: "Filled so far", cells: [shown(amt(sum)), shown("each its own fills"), shown(amt(sum))] },
            ...[...slices.values()].map((f, i) => ({
              field: `Slice touched #${i + 1}`,
              cells: [shown("its own slice"), shown(`${amt(f.sliceAmount)} at ${priceToHuman(BigInt(f.price), q.decimals ?? 6, 4)}`), shown(`${amt(f.sliceAmount)} at ${priceToHuman(BigInt(f.price), q.decimals ?? 6, 4)} ${q.symbol}, side ${f.side === 0 ? "sell" : "buy"}`)] as VisReport["stages"][number]["rows"][number]["cells"],
            })),
            { field: "Remaining", cells: [shown("known to the owner"), ownerOnly, hidden("Hidden; the cover left bounds it")] },
          ],
        },
      ],
      source: `Order #${o.id}: Posted ${o.postTx ? shortAddress(o.postTx, 8, 6) : ""} and ${fills.length} Filled event(s) on ${CHAIN.name}.`,
    };
  }, [o, fills, j, b, q]);
  return (
    <div className="panel">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <p className="cm m-0">// order #{o.id}: what the public could read after each real fill</p>
        <span className="mono text-[13px]">fill {j} of {fills.length}</span>
      </div>
      {fills.length ? <input className="mt-3" type="range" min={0} max={fills.length} value={j} onChange={(e) => setJ(Number(e.target.value))} aria-label="Fills so far" /> : null}
      <div className="mt-5">
        <VisTable report={report} testid="book-vis" />
      </div>
      {fills.length ? (
        <ul className="m-0 mt-4 grid list-none gap-1 p-0">
          {fills.map((f) => (
            <li key={f.tx + f.fillNo} className="cm sm">
              // fill {f.fillNo}: {rawText(f.amount, b.decimals, 6)} {b.symbol} at {priceToHuman(BigInt(f.price), q.decimals ?? 6, 4)} by {shortAddress(f.taker)} ·{" "}
              <a className="ulink" href={explorerTx(f.tx)} target="_blank" rel="noreferrer">tx ↗</a>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
