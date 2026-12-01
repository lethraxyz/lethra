import "server-only";
import { memo } from "@/lib/server/chainread";
import { readCappedResponse } from "@/lib/server/capped";
import { VENUE_API, type PerpBook, type PerpMarket, type PerpOrder } from "@/lib/perps/types";

/*
 * Reads the perp venue's PUBLIC endpoints (no key, no account) on the server, so a visitor's browser never talks to the venue.
 * The host is fixed in code (VENUE_API); only the path and an integer market id vary. https only, redirects refused, answers
 * capped in size and time. Nothing here can be pointed at another host by a visitor.
 */

const HOST = new URL(VENUE_API).host;
const MAX_BYTES = 600_000;

async function getJson<T>(path: string): Promise<T> {
  const url = new URL(path, VENUE_API);
  if (url.protocol !== "https:" || url.host !== HOST) throw new Error("refused host");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7_000);
  try {
    const res = await fetch(url, { headers: { accept: "application/json", "user-agent": "Mozilla/5.0 (compatible; visibility-check)" }, redirect: "manual", cache: "no-store", signal: ctrl.signal });
    if (res.status !== 200) throw new Error(`venue answered ${res.status}`);
    const text = await readCappedResponse(res, MAX_BYTES);
    if (text === null) throw new Error("venue answer too large");
    return JSON.parse(text) as T;
  } finally {
    clearTimeout(timer);
  }
}

type RawMarket = { symbol: string; market_id: number; market_type?: string; status?: string; last_trade_price?: number | string; daily_trades_count?: number };

export const perpMarkets = memo<PerpMarket[]>(5 * 60_000, async () => {
  // The full list (with daily charts) is large; it is read rarely and trimmed here.
  const url = new URL("/api/v1/orderBookDetails", VENUE_API);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9_000);
  try {
    const res = await fetch(url, { headers: { accept: "application/json" }, redirect: "manual", cache: "no-store", signal: ctrl.signal });
    if (res.status !== 200) throw new Error(`venue answered ${res.status}`);
    const text = await readCappedResponse(res, 2_500_000);
    if (text === null) throw new Error("venue answer too large");
    const j = JSON.parse(text) as { order_book_details?: RawMarket[]; spot_order_book_details?: RawMarket[] };
    const map = (m: RawMarket, type: "perp" | "spot"): PerpMarket => ({
      id: Number(m.market_id),
      symbol: String(m.symbol).replace(/[^\w./:-]/g, "").slice(0, 24),
      type,
      lastPrice: m.last_trade_price !== undefined && Number(m.last_trade_price) > 0 ? Number(m.last_trade_price) : null,
      dailyTrades: typeof m.daily_trades_count === "number" ? m.daily_trades_count : null,
    });
    const all = [
      ...(j.order_book_details ?? []).filter((m) => m.status === "active").map((m) => map(m, "perp")),
      ...(j.spot_order_book_details ?? []).filter((m) => m.status === "active").map((m) => map(m, "spot")),
    ].filter((m) => Number.isInteger(m.id) && m.id >= 0);
    return all.sort((a, b) => (b.dailyTrades ?? 0) - (a.dailyTrades ?? 0));
  } finally {
    clearTimeout(timer);
  }
});

type RawOrder = { order_id?: string; order_index?: number; owner_account_index: number; initial_base_amount: string; remaining_base_amount: string; price: string; order_expiry?: number };
type RawTrade = {
  trade_id_str?: string;
  trade_id?: number;
  timestamp: number;
  size: string;
  price: string;
  usd_amount: string;
  ask_account_id: number;
  bid_account_id: number;
  is_maker_ask: boolean;
  taker_position_size_before?: string;
  taker_entry_quote_before?: string;
  maker_position_size_before?: string;
  block_height?: number;
};

const num = (s: unknown) => (typeof s === "string" && /^-?\d+(\.\d+)?$/.test(s) ? s : typeof s === "number" && Number.isFinite(s) ? String(s) : "0");

export const perpBook = memo<PerpBook>(8_000, async (key) => {
  const id = Number(key);
  const markets = await perpMarkets("all");
  const market = markets.find((m) => m.id === id);
  if (!market) throw new Error("unknown market");
  const ordersPath = `/api/v1/orderBookOrders?market_id=${id}&limit=12`;
  const tradesPath = `/api/v1/recentTrades?market_id=${id}&limit=25&sort_by=timestamp`;
  const [o, t] = await Promise.all([getJson<{ asks?: RawOrder[]; bids?: RawOrder[] }>(ordersPath), getJson<{ trades?: RawTrade[] }>(tradesPath)]);
  const mapOrder = (side: "ask" | "bid") => (r: RawOrder): PerpOrder => ({
    side,
    orderId: String(r.order_id ?? r.order_index ?? "").slice(0, 24),
    owner: Number(r.owner_account_index),
    initial: num(r.initial_base_amount),
    remaining: num(r.remaining_base_amount),
    price: num(r.price),
    expiry: typeof r.order_expiry === "number" ? r.order_expiry : null,
  });
  return {
    market,
    asks: (o.asks ?? []).slice(0, 12).map(mapOrder("ask")),
    bids: (o.bids ?? []).slice(0, 12).map(mapOrder("bid")),
    trades: (t.trades ?? []).slice(0, 25).map((r) => ({
      tradeId: String(r.trade_id_str ?? r.trade_id ?? "").slice(0, 24),
      time: Number(r.timestamp),
      size: num(r.size),
      price: num(r.price),
      usd: num(r.usd_amount),
      askAccount: Number(r.ask_account_id),
      bidAccount: Number(r.bid_account_id),
      makerIsAsk: Boolean(r.is_maker_ask),
      takerPositionBefore: r.taker_position_size_before !== undefined ? num(r.taker_position_size_before) : null,
      takerEntryQuoteBefore: r.taker_entry_quote_before !== undefined ? num(r.taker_entry_quote_before) : null,
      makerPositionBefore: r.maker_position_size_before !== undefined ? num(r.maker_position_size_before) : null,
      blockHeight: typeof r.block_height === "number" ? r.block_height : null,
    })),
    endpoints: [`${VENUE_API}${ordersPath}`, `${VENUE_API}${tradesPath}`],
    readAt: Date.now(),
  };
});
