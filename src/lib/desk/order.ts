import { bytesToHex, type Hex } from "viem";
import type { TokenRef } from "@/config/dex";
import {
  cutSizes,
  leafOf,
  padLeafOf,
  priceFromHuman,
  proofOf,
  quoteFor,
  rootOf,
  termsHash,
  TREE_LEAVES,
  ZERO_ADDRESS,
  type Side,
  type Slice,
  SIDE_SELL,
} from "@/lib/desk/slices";

/*
 * A sealed order as the trader's browser holds it: every slice with its salt, the padding leaves, the terms salt. Only the
 * root, the terms hash, the covers, the tokens and the expiry ever go on chain. This object is the trader's own record (kept
 * in this browser, exportable as JSON); without it nobody can open the order.
 */

export type DraftInput = {
  base: TokenRef;
  quote: TokenRef;
  side: Side;
  /** Total size in base tokens, human ("2.5"). */
  size: string;
  /** Limit price, quote per base, human ("3100"). */
  limit: string;
  /** Number of real slices (1..8). */
  slices: number;
  /** Extra base (sell) or quote (buy) escrowed above what the order needs, in percent, so the cover does not equal the size. */
  padPct: number;
  /** Escrow the other token too, so the side does not show. Human amount of that token (0 = do not). */
  decoy: string;
  /** Hours until expiry (1..2160). */
  hours: number;
  /** Optional counterparty that alone may fill every slice. */
  taker?: Hex;
  /** Unix seconds "now" (chain time when known). */
  now: number;
  chainId: number;
  desk: string;
};

export type SealedOrder = {
  v: 1;
  chainId: number;
  desk: string;
  base: TokenRef;
  quote: TokenRef;
  side: Side;
  size: string;
  limit: string;
  expiry: number;
  slices: { side: Side; amount: string; price: string; taker: Hex; salt: Hex; position: number }[];
  pads: Hex[];
  leaves: Hex[];
  root: Hex;
  termsSalt: Hex;
  termsHash: Hex;
  baseCover: string;
  quoteCover: string;
  createdAt: number;
  /** Set once the post transaction is mined. */
  id?: number;
  postTx?: string;
  owner?: string;
};

export const sliceOf = (s: SealedOrder["slices"][number]): Slice => ({ side: s.side, amount: BigInt(s.amount), price: BigInt(s.price), taker: s.taker, salt: s.salt });

const unitOf = (t: TokenRef) => 10n ** BigInt(t.decimals);

export function parseHuman(v: string, decimals: number): bigint {
  const t = v.trim();
  if (!/^\d+(\.\d+)?$/.test(t)) throw new Error("Enter a plain number, like 2.5");
  const [w, f = ""] = t.split(".");
  if (f.length > decimals) throw new Error(`At most ${decimals} decimals`);
  return BigInt(w) * 10n ** BigInt(decimals) + BigInt((f + "0".repeat(decimals)).slice(0, decimals) || "0");
}

/** Builds a sealed order from the form. `random32` returns 32 random bytes (crypto.getRandomValues in the browser). */
export function buildOrder(input: DraftInput, random32: () => Uint8Array, rand: () => number): SealedOrder {
  const size = parseHuman(input.size, input.base.decimals);
  if (size <= 0n) throw new Error("Size must be above zero");
  const price = priceFromHuman(input.limit.trim(), input.quote.decimals);
  if (price <= 0n) throw new Error("Limit must be above zero");
  const count = Math.max(1, Math.min(TREE_LEAVES, Math.floor(input.slices)));
  const parts = cutSizes(size, count, rand);
  const taker = input.taker ?? ZERO_ADDRESS;
  const slices: Slice[] = parts.map((amount) => ({ side: input.side, amount, price, taker, salt: bytesToHex(random32()) }));
  // Random positions in the tree for the real slices; the rest are padding.
  const positions = Array.from({ length: TREE_LEAVES }, (_, i) => i);
  for (let i = positions.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [positions[i], positions[j]] = [positions[j], positions[i]];
  }
  const leaves: Hex[] = new Array(TREE_LEAVES);
  const pads: Hex[] = [];
  slices.forEach((s, k) => (leaves[positions[k]] = leafOf(s)));
  for (let i = 0; i < TREE_LEAVES; i++) {
    if (!leaves[i]) {
      const r = bytesToHex(random32());
      pads.push(r);
      leaves[i] = padLeafOf(r);
    }
  }
  const root = rootOf(leaves);
  const termsSalt = bytesToHex(random32());
  const pad = BigInt(Math.max(0, Math.min(500, Math.round(input.padPct))));
  const decoySide = input.side === SIDE_SELL ? input.quote : input.base;
  const decoy = input.decoy.trim() === "" ? 0n : parseHuman(input.decoy, decoySide.decimals);
  let baseCover: bigint;
  let quoteCover: bigint;
  if (input.side === SIDE_SELL) {
    baseCover = size + (size * pad) / 100n;
    quoteCover = decoy;
  } else {
    const need = quoteFor(size, price, unitOf(input.base), true);
    quoteCover = need + (need * pad) / 100n;
    baseCover = decoy;
  }
  const hours = Math.max(1, Math.min(24 * 90, Math.floor(input.hours)));
  return {
    v: 1,
    chainId: input.chainId,
    desk: input.desk,
    base: input.base,
    quote: input.quote,
    side: input.side,
    size: size.toString(),
    limit: price.toString(),
    expiry: input.now + hours * 3600,
    slices: slices.map((s, k) => ({ side: s.side, amount: s.amount.toString(), price: s.price.toString(), taker: s.taker, salt: s.salt, position: positions[k] })),
    pads,
    leaves,
    root,
    termsSalt,
    termsHash: termsHash(input.side, size, price, root, termsSalt),
    baseCover: baseCover.toString(),
    quoteCover: quoteCover.toString(),
    createdAt: input.now,
  };
}

/** Checks a held order against itself: every leaf from its slices and pads, the root, the terms hash, and slice sizes summing to the size. */
export function checkOrder(o: SealedOrder): { ok: boolean; problems: string[] } {
  const problems: string[] = [];
  const leaves: Hex[] = new Array(TREE_LEAVES);
  for (const s of o.slices) leaves[s.position] = leafOf(sliceOf(s));
  let p = 0;
  for (let i = 0; i < TREE_LEAVES; i++) if (!leaves[i]) leaves[i] = padLeafOf(o.pads[p++] ?? "0x");
  if (leaves.some((l, i) => l !== o.leaves[i])) problems.push("A leaf does not match its slice or padding");
  const root = rootOf(leaves);
  if (root !== o.root) problems.push("The leaves do not hash to the root");
  if (termsHash(o.side, BigInt(o.size), BigInt(o.limit), o.root, o.termsSalt) !== o.termsHash) problems.push("Side, size, limit and salt do not open the terms hash");
  const sum = o.slices.reduce((a, s) => a + BigInt(s.amount), 0n);
  if (sum !== BigInt(o.size)) problems.push("Slice amounts do not add up to the size");
  if (o.slices.some((s) => s.side !== o.side)) problems.push("A slice has another side");
  const worst = o.slices.some((s) => (o.side === SIDE_SELL ? BigInt(s.price) < BigInt(o.limit) : BigInt(s.price) > BigInt(o.limit)));
  if (worst) problems.push("A slice is priced past the limit");
  return { ok: problems.length === 0, problems };
}

// ------------------------------------------------------------------ tickets

/** What a counterparty needs to fill one slice: the order id, the slice, and its proof. Nothing about the other slices. */
export type Ticket = { v: 1; chainId: number; desk: string; id: number; slice: { side: Side; amount: string; price: string; taker: Hex; salt: Hex }; proof: Hex[] };

export function ticketFor(o: SealedOrder, k: number): Ticket {
  if (!o.id) throw new Error("Post the order first: a ticket needs its on-chain id");
  const s = o.slices[k];
  return { v: 1, chainId: o.chainId, desk: o.desk, id: o.id, slice: { side: s.side, amount: s.amount, price: s.price, taker: s.taker, salt: s.salt }, proof: proofOf(o.leaves, s.position) };
}

const b64url = (s: string) => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (s: string) => atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));

export const encodeTicket = (t: Ticket) => b64url(JSON.stringify(t));

export function decodeTicket(raw: string): Ticket {
  if (raw.length > 4000) throw new Error("Ticket too long");
  const t = JSON.parse(unb64url(raw.trim())) as Ticket;
  const hex32 = /^0x[0-9a-fA-F]{64}$/;
  const ok =
    t &&
    t.v === 1 &&
    Number.isInteger(t.id) &&
    t.id > 0 &&
    /^0x[0-9a-fA-F]{40}$/.test(t.desk) &&
    (t.slice.side === 0 || t.slice.side === 1) &&
    /^\d+$/.test(t.slice.amount) &&
    /^\d+$/.test(t.slice.price) &&
    /^0x[0-9a-fA-F]{40}$/.test(t.slice.taker) &&
    hex32.test(t.slice.salt) &&
    Array.isArray(t.proof) &&
    t.proof.length <= 8 &&
    t.proof.every((p) => hex32.test(p));
  if (!ok) throw new Error("This is not a Lethra slice ticket");
  return t;
}
