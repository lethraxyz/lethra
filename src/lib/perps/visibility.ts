import type { PerpOrder, PerpTrade } from "@/lib/perps/types";
import { hidden, shown, type VisReport } from "@/lib/vis";

/*
 * Visibility of a real order and a real trade on the perp venue, from what its public endpoints returned. The venue runs
 * its own order book: the "middle" party is the venue itself, which sees everything about every order. The question is what
 * its public API hands to anyone.
 */

const utc = (ms: number) => new Date(ms).toISOString().slice(0, 16).replace("T", " ") + " UTC";

export function perpOrderReport(o: PerpOrder, symbol: string, endpoint: string): VisReport {
  const filled = +(Number(o.initial) - Number(o.remaining)).toFixed(8);
  const exp = o.expiry ? utc(o.expiry) : "—";
  const side = o.side === "ask" ? "Sell" : "Buy";
  const pub = (t: string) => shown(`${t} (public API)`);
  return {
    columns: ["Trader", "The venue", "Public (anyone calling its API)"],
    stages: [
      {
        key: "resting",
        label: "Resting on the book",
        when: `A ${side.toLowerCase()} order on ${symbol}, read from the venue's public order list.`,
        rows: [
          { field: "Side", cells: [shown(side), shown(side), pub(side)] },
          { field: "Account", cells: [shown(`#${o.owner}`), shown(`#${o.owner}`), pub(`account #${o.owner}`)] },
          { field: "Total size (Y)", cells: [shown(o.initial), shown(o.initial), pub(o.initial)] },
          { field: "Filled so far (X)", cells: [shown(String(filled)), shown(String(filled)), pub(String(filled))] },
          { field: "Remaining", cells: [shown(o.remaining), shown(o.remaining), pub(o.remaining)] },
          { field: "Limit price", cells: [shown(o.price), shown(o.price), pub(o.price)] },
          { field: "Expiry", cells: [shown(exp), shown(exp), pub(exp)] },
        ],
      },
    ],
    source: `GET ${endpoint}`,
  };
}

export function perpTradeReport(t: PerpTrade, symbol: string, endpoint: string): VisReport {
  const taker = t.makerIsAsk ? t.bidAccount : t.askAccount;
  const maker = t.makerIsAsk ? t.askAccount : t.bidAccount;
  const pub = (s: string) => shown(`${s} (public API)`);
  const v = (s: string | null) => (s === null ? hidden("Not in the answer") : pub(s));
  const sizePrice = `${t.size} at ${t.price}`;
  return {
    columns: ["Trader", "The venue", "Public (anyone calling its API)"],
    stages: [
      {
        key: "filled",
        label: "After the fill",
        when: `Trade ${t.tradeId} on ${symbol}, ${new Date(t.time).toISOString().slice(11, 19)} UTC.`,
        rows: [
          { field: "Size and price", cells: [shown(sizePrice), shown(sizePrice), pub(`${sizePrice}, ${t.usd} USD`)] },
          { field: "Taker account", cells: [shown(`#${taker}`), shown(`#${taker}`), pub(`#${taker}`)] },
          { field: "Maker account", cells: [shown(`#${maker}`), shown(`#${maker}`), pub(`#${maker}`)] },
          { field: "Taker's position before", cells: [shown(t.takerPositionBefore ?? "—"), shown(t.takerPositionBefore ?? "—"), v(t.takerPositionBefore)] },
          { field: "Taker's entry value before", cells: [shown(t.takerEntryQuoteBefore ?? "—"), shown(t.takerEntryQuoteBefore ?? "—"), v(t.takerEntryQuoteBefore)] },
          { field: "Maker's position before", cells: [shown(t.makerPositionBefore ?? "—"), shown(t.makerPositionBefore ?? "—"), v(t.makerPositionBefore)] },
        ],
      },
    ],
    source: `GET ${endpoint}`,
  };
}
