/* The perp venue's public data, as Lethra's server passes it on (only the fields the visibility table uses). */

export type PerpMarket = { id: number; symbol: string; type: "perp" | "spot"; lastPrice: number | null; dailyTrades: number | null };

export type PerpOrder = { side: "ask" | "bid"; orderId: string; owner: number; initial: string; remaining: string; price: string; expiry: number | null };

export type PerpTrade = {
  tradeId: string;
  time: number;
  size: string;
  price: string;
  usd: string;
  askAccount: number;
  bidAccount: number;
  makerIsAsk: boolean;
  takerPositionBefore: string | null;
  takerEntryQuoteBefore: string | null;
  makerPositionBefore: string | null;
  blockHeight: number | null;
};

export type PerpBook = { market: PerpMarket; asks: PerpOrder[]; bids: PerpOrder[]; trades: PerpTrade[]; endpoints: string[]; readAt: number };

export const VENUE_API = "https://api.rh.lighter.xyz";
