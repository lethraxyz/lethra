import { TOPICS, V4_POOL_MANAGER, WETH } from "@/config/dex";

/*
 * What a swap's receipt logs make public: every pool Swap event (Uniswap V2, V3 and v4 shapes) and the sender's net token
 * flows from ERC-20 Transfer events. Pure: the caller passes the logs.
 */

export type LogLike = { address: string; topics: string[]; data: string; logIndex?: string };

export type PoolSwap = { venue: "Uniswap V2 pool" | "Uniswap V3 pool" | "v4 PoolManager"; pool: string; amounts: string[]; logIndex: number };
export type Flow = { token: string; net: bigint; in: bigint; out: bigint };

const words = (data: string) => (data.slice(2).match(/.{64}/g) ?? []).map((w) => `0x${w}`);
const signed = (w: string, bits = 256) => {
  const v = BigInt(w);
  const top = 1n << BigInt(bits - 1);
  const mask = (1n << BigInt(bits)) - 1n;
  const x = v & mask;
  return x >= top ? x - (1n << BigInt(bits)) : x;
};
const topicAddr = (t: string) => `0x${t.slice(26)}`.toLowerCase();

export function poolSwaps(logs: LogLike[]): PoolSwap[] {
  const out: PoolSwap[] = [];
  for (const l of logs) {
    const t0 = l.topics[0]?.toLowerCase();
    const w = words(l.data);
    const idx = l.logIndex ? Number(BigInt(l.logIndex)) : 0;
    if (t0 === TOPICS.v2Swap && w.length >= 4) {
      out.push({ venue: "Uniswap V2 pool", pool: l.address.toLowerCase(), amounts: [`in0 ${BigInt(w[0])}`, `in1 ${BigInt(w[1])}`, `out0 ${BigInt(w[2])}`, `out1 ${BigInt(w[3])}`], logIndex: idx });
    } else if (t0 === TOPICS.v3Swap && w.length >= 2) {
      out.push({ venue: "Uniswap V3 pool", pool: l.address.toLowerCase(), amounts: [`amount0 ${signed(w[0])}`, `amount1 ${signed(w[1])}`], logIndex: idx });
    } else if (t0 === TOPICS.v4Swap && l.address.toLowerCase() === V4_POOL_MANAGER && w.length >= 2) {
      out.push({ venue: "v4 PoolManager", pool: l.topics[1]?.toLowerCase() ?? "", amounts: [`amount0 ${signed(w[0], 128)}`, `amount1 ${signed(w[1], 128)}`], logIndex: idx });
    }
  }
  return out;
}

/** Net ERC-20 flows of `who` in these logs (WETH deposits/withdrawals by `who` included). */
export function flowsOf(logs: LogLike[], who: string): Flow[] {
  const me = who.toLowerCase();
  const m = new Map<string, Flow>();
  const get = (token: string) => {
    const k = token.toLowerCase();
    if (!m.has(k)) m.set(k, { token: k, net: 0n, in: 0n, out: 0n });
    return m.get(k)!;
  };
  for (const l of logs) {
    const t0 = l.topics[0]?.toLowerCase();
    if (t0 === TOPICS.transfer && l.topics.length === 3 && l.data.length >= 66) {
      const from = topicAddr(l.topics[1]);
      const to = topicAddr(l.topics[2]);
      const v = BigInt(words(l.data)[0]);
      if (from === me && to !== me) {
        const f = get(l.address);
        f.out += v;
        f.net -= v;
      } else if (to === me && from !== me) {
        const f = get(l.address);
        f.in += v;
        f.net += v;
      }
    }
  }
  return [...m.values()].filter((f) => f.in > 0n || f.out > 0n);
}

/** WETH unwrapped in this transaction (Withdrawal events of WETH), whoever asked: ETH paid out by a router shows only here. */
export function wethUnwrapped(logs: LogLike[]): bigint {
  let n = 0n;
  for (const l of logs) if (l.address.toLowerCase() === WETH.address && l.topics[0]?.toLowerCase() === TOPICS.wethWithdrawal) n += BigInt(words(l.data)[0] ?? "0x0");
  return n;
}
