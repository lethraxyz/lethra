"use client";

import { useMemo, useState } from "react";
import { useJson } from "@/lib/useJson";
import { perpOrderReport, perpTradeReport } from "@/lib/perps/visibility";
import type { PerpBook, PerpMarket } from "@/lib/perps/types";
import { VisTable } from "@/components/vis/VisTable";

/*
 * Perps: what the perp venue's public endpoints publish about real orders and trades, read through Lethra's server when the
 * page opens. Lethra does not trade perps; it shows what anyone can read about the people who do.
 */
export function PerpsApp() {
  const list = useJson<{ markets: PerpMarket[] }>("/api/perps", 300_000);
  const [chosen, setMarket] = useState<number | null>(null);
  const markets = useMemo(() => list.data?.markets ?? [], [list.data]);
  // Default: the market with the most trades today.
  const market = chosen ?? markets[0]?.id ?? null;
  const book = useJson<PerpBook>(market === null ? null : `/api/perps?market=${market}`, 15_000);
  const [picked, setPick] = useState<{ market: number | null; kind: "order" | "trade"; i: number }>({ market: null, kind: "order", i: 0 });
  const pick = useMemo(() => (picked.market === market ? picked : { market, kind: "order" as const, i: 0 }), [picked, market]);
  const b = book.data && book.data.market.id === market ? book.data : null;
  const orders = useMemo(() => (b ? [...b.asks.slice(0, 6), ...b.bids.slice(0, 6)] : []), [b]);
  const report = useMemo(() => {
    if (!b) return null;
    if (pick.kind === "trade" && b.trades[pick.i]) return perpTradeReport(b.trades[pick.i], b.market.symbol, b.endpoints[1]);
    const o = orders[pick.i] ?? orders[0];
    return o ? perpOrderReport(o, b.market.symbol, b.endpoints[0]) : null;
  }, [b, orders, pick]);
  const partial = orders.filter((o) => Number(o.remaining) < Number(o.initial)).length;
  const accounts = new Set(orders.map((o) => o.owner)).size;

  return (
    <div className="wrap grid grid-cols-1 gap-8 pb-24">
      <div className="flex min-w-0 flex-wrap items-end gap-4">
        <label className="fld w-full max-w-[520px] min-w-0">
          <span>// market (sorted by trades today)</span>
          <select className="inp" value={market ?? ""} onChange={(e) => setMarket(Number(e.target.value))} data-testid="perp-market">
            {markets.slice(0, 80).map((m) => (
              <option key={m.id} value={m.id}>
                {m.symbol} · {m.type} · #{m.id}
                {m.dailyTrades !== null ? ` · ${m.dailyTrades.toLocaleString("en-US")} trades today` : ""}
              </option>
            ))}
          </select>
        </label>
        <span className="cm sm pb-3">
          <span className={`dot ${b ? "ping" : list.error || book.error ? "bad" : "off"} mr-2`} />
          {b ? `read ${new Date(b.readAt).toISOString().slice(11, 19)} UTC through this site's server` : list.error || book.error || "reading the venue's public API…"}
        </span>
      </div>

      {b ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3" data-rows>
          <div className="panel">
            <p className="cm m-0">// resting orders shown</p>
            <p className="h3 mt-2">{orders.length}</p>
            <p className="body m-0 text-[14px]">each with its account number, full size and remaining size</p>
          </div>
          <div className="panel">
            <p className="cm m-0">// partly filled, X of Y public</p>
            <p className="h3 mt-2">{partial}</p>
            <p className="body m-0 text-[14px]">orders where anyone can read both the filled part and the original size</p>
          </div>
          <div className="panel">
            <p className="cm m-0">// distinct accounts behind them</p>
            <p className="h3 mt-2">{accounts}</p>
            <p className="body m-0 text-[14px]">account numbers are stable, so one account&apos;s orders and trades can be followed over time</p>
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <section className="ed" aria-label="Order book as published">
          <div className="bar">
            <span className="tab" aria-selected="true"><i /><span className="nm">{b?.market.symbol ?? "…"}</span> orders.json</span>
          </div>
          <div className="scroll-x">
            <table className="tbl" data-testid="perp-orders">
              <thead>
                <tr><th>side</th><th>account</th><th className="num">total (Y)</th><th className="num">filled (X)</th><th className="num">remaining</th><th className="num">price</th></tr>
              </thead>
              <tbody>
                {orders.map((o, i) => (
                  <tr key={`${o.orderId}-${i}`} onClick={() => setPick({ market, kind: "order", i })} className={`cursor-pointer hover:bg-[var(--panel)] ${pick.kind === "order" && pick.i === i ? "bg-[var(--panel)]" : ""}`}>
                    <td className={o.side === "ask" ? "text-[var(--bad)]" : "text-[var(--flare)]"}>{o.side === "ask" ? "sell" : "buy"}</td>
                    <td className="mono text-[13px]">#{o.owner}</td>
                    <td className="num">{o.initial}</td>
                    <td className="num">{+(Number(o.initial) - Number(o.remaining)).toFixed(8)}</td>
                    <td className="num">{o.remaining}</td>
                    <td className="num">{o.price}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="status"><span className="grow">GET {b?.endpoints[0] ?? "…"}</span></div>
        </section>
        <section className="ed" aria-label="Recent trades as published">
          <div className="bar">
            <span className="tab" aria-selected="true"><i /><span className="nm">{b?.market.symbol ?? "…"}</span> trades.json</span>
          </div>
          <div className="scroll-x">
            <table className="tbl" data-testid="perp-trades">
              <thead>
                <tr><th>time UTC</th><th className="num">size</th><th className="num">price</th><th>taker</th><th>maker</th><th className="num">taker pos. before</th></tr>
              </thead>
              <tbody>
                {b?.trades.slice(0, 12).map((t, i) => (
                  <tr key={t.tradeId} onClick={() => setPick({ market, kind: "trade", i })} className={`cursor-pointer hover:bg-[var(--panel)] ${pick.kind === "trade" && pick.i === i ? "bg-[var(--panel)]" : ""}`}>
                    <td className="mono text-[12px]">{new Date(t.time).toISOString().slice(11, 19)}</td>
                    <td className="num">{t.size}</td>
                    <td className="num">{t.price}</td>
                    <td className="mono text-[12px]">#{t.makerIsAsk ? t.bidAccount : t.askAccount}</td>
                    <td className="mono text-[12px]">#{t.makerIsAsk ? t.askAccount : t.bidAccount}</td>
                    <td className="num">{t.takerPositionBefore ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="status"><span className="grow">GET {b?.endpoints[1] ?? "…"}</span></div>
        </section>
      </div>

      {report ? (
        <section className="panel">
          <p className="cm m-0">// the selected {pick.kind}, three viewpoints</p>
          <div className="mt-4">
            <VisTable report={report} testid="perp-vis" />
          </div>
        </section>
      ) : null}
    </div>
  );
}
