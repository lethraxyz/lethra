/* The sealed desk as /api/desk returns it: orders, fills and cancels from the contract's own events and state. */

export type DeskOrder = {
  id: number;
  owner: string;
  base: string;
  quote: string;
  baseCover: string;
  quoteCover: string;
  postedBase: string;
  postedQuote: string;
  root: string;
  termsHash: string;
  expiry: number;
  open: boolean;
  fills: number;
  postTx: string | null;
  postBlock: number | null;
};

export type DeskFill = {
  id: number;
  taker: string;
  leaf: string;
  fillNo: number;
  side: 0 | 1;
  amount: string;
  price: string;
  quoteAmount: string;
  sliceFilled: string;
  sliceAmount: string;
  tx: string;
  block: number;
};

export type DeskCancel = { id: number; owner: string; baseReturned: string; quoteReturned: string; tx: string; block: number };

export type Reserve = { token: string; symbol: string; decimals: number | null; held: string | null; escrowed: string | null; openCover: string };

export type DeskView =
  | { deployed: false; reason: string; readAt: number }
  | {
      deployed: true;
      address: string;
      deployBlock: number;
      head: number;
      orderCount: number;
      orders: DeskOrder[];
      fills: DeskFill[];
      cancels: DeskCancel[];
      reserves: Reserve[];
      tokens: Record<string, { symbol: string; decimals: number | null }>;
      scan: { fromBlock: number; toBlock: number; gaps: [number, number][]; stopped: boolean };
      readAt: number;
    };
