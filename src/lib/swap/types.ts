import type { DecodedSwap } from "@/lib/swap/decode";
import type { PoolSwap } from "@/lib/swap/logs";

/** A decoded swap transaction as the server returns it (bigints as decimal strings). */
export type TokenMeta = { symbol: string; decimals: number | null };

export type SwapView = {
  hash: string;
  block: number;
  time: number | null;
  from: string;
  to: string | null;
  value: string;
  status: "success" | "reverted";
  gasUsed: string | null;
  inputBytes: number;
  decoded: Jsonish<DecodedSwap>;
  swaps: PoolSwap[];
  flows: { token: string; net: string; in: string; out: string }[];
  unwrapped: string;
  tokens: Record<string, TokenMeta>;
  readAt: number;
};

export type SwapSummary = { hash: string; block: number; router: string; fn: string; path: string[]; symbols: string[] };

/** bigint fields turned into strings for JSON. */
export type Jsonish<T> = T extends bigint ? string : T extends (infer U)[] ? Jsonish<U>[] : T extends object ? { [K in keyof T]: Jsonish<T[K]> } : T;

export function jsonish<T>(v: T): Jsonish<T> {
  return JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? x.toString() : x))) as Jsonish<T>;
}
