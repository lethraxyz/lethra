import { concat, encodeAbiParameters, keccak256, parseUnits, toBytes, type Hex } from "viem";

/*
 * TypeScript mirror of contracts/src/LethraSliceMath.sol. Every hash here must equal the contract's byte for byte
 * (src/lib/desk/slices.test.ts checks fixed vectors produced by forge).
 */

export const SIDE_SELL = 0 as const;
export const SIDE_BUY = 1 as const;
export type Side = typeof SIDE_SELL | typeof SIDE_BUY;

export const PRICE_SCALE = 10n ** 18n;
export const MAX_AMOUNT = (1n << 128n) - 1n;
export const MAX_PRICE = (1n << 160n) - 1n;
export const TERMS_TAG = keccak256(toBytes("lethra.terms.v1"));
/** Leaves per order tree. Real slices are padded with random leaves up to this count, so the count stays hidden. */
export const TREE_LEAVES = 8;
export const MAX_SLICES = TREE_LEAVES;

export type Slice = { side: Side; amount: bigint; price: bigint; taker: Hex; salt: Hex };

export const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000" as Hex;

const SLICE_TYPES = [{ type: "uint8" }, { type: "uint256" }, { type: "uint256" }, { type: "address" }, { type: "bytes32" }] as const;

export function leafOf(s: Slice): Hex {
  const inner = keccak256(encodeAbiParameters(SLICE_TYPES, [s.side, s.amount, s.price, s.taker, s.salt]));
  return keccak256(concat(["0x00", inner]));
}

/** A padding leaf: same shape as a real leaf (0x00 prefix over 32 bytes), made from random bytes nobody can open. */
export const padLeafOf = (random: Hex): Hex => keccak256(concat(["0x00", random]));

export function nodeOf(a: Hex, b: Hex): Hex {
  return BigInt(a) < BigInt(b) ? keccak256(concat(["0x01", a, b])) : keccak256(concat(["0x01", b, a]));
}

/** Every level of the tree, leaves first; the last level holds the root. The leaf count must be a power of two. */
export function layersOf(leaves: Hex[]): Hex[][] {
  if (leaves.length === 0 || (leaves.length & (leaves.length - 1)) !== 0) throw new Error("leaf count must be a power of two");
  const layers: Hex[][] = [leaves];
  while (layers[layers.length - 1].length > 1) {
    const prev = layers[layers.length - 1];
    const next: Hex[] = [];
    for (let i = 0; i < prev.length; i += 2) next.push(nodeOf(prev[i], prev[i + 1]));
    layers.push(next);
  }
  return layers;
}

export const rootOf = (leaves: Hex[]): Hex => layersOf(leaves).at(-1)![0];

export function proofOf(leaves: Hex[], index: number): Hex[] {
  const layers = layersOf(leaves);
  const proof: Hex[] = [];
  let i = index;
  for (let d = 0; d < layers.length - 1; d++) {
    proof.push(layers[d][i ^ 1]);
    i >>= 1;
  }
  return proof;
}

export function verify(proof: Hex[], root: Hex, leaf: Hex): boolean {
  let h = leaf;
  for (const p of proof) h = nodeOf(h, p);
  return h.toLowerCase() === root.toLowerCase();
}

export function termsHash(side: Side, size: bigint, limitPrice: bigint, root: Hex, salt: Hex): Hex {
  return keccak256(
    encodeAbiParameters([{ type: "bytes32" }, { type: "uint8" }, { type: "uint256" }, { type: "uint256" }, { type: "bytes32" }, { type: "bytes32" }], [TERMS_TAG, side, size, limitPrice, root, salt]),
  );
}

/** Quote moved for `amount` base at `price`; rounded up when the owner receives quote, down when the owner pays it. */
export function quoteFor(amount: bigint, price: bigint, baseUnit: bigint, roundUp: boolean): bigint {
  const den = baseUnit * PRICE_SCALE;
  const num = amount * price;
  const q = num / den;
  return roundUp && q * den !== num ? q + 1n : q;
}

/** On-chain price from a human price ("3000.5" quote per whole base): raw quote units per whole base, times 1e18. */
export const priceFromHuman = (human: string, quoteDecimals: number): bigint => parseUnits(human, quoteDecimals + 18);

/** Human price back from the on-chain price. */
export function priceToHuman(price: bigint, quoteDecimals: number, digits = 6): string {
  const scale = 10n ** BigInt(quoteDecimals + 18);
  const whole = price / scale;
  const frac = (price % scale).toString().padStart(quoteDecimals + 18, "0").slice(0, digits).replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole.toString();
}

/**
 * Cuts `total` into `count` uneven positive parts that add up exactly. `rand` returns numbers in [0, 1); weights between 0.5
 * and 1.5 keep every part within a factor of three of the others.
 */
export function cutSizes(total: bigint, count: number, rand: () => number): bigint[] {
  if (count < 1 || count > MAX_SLICES) throw new Error(`between 1 and ${MAX_SLICES} slices`);
  if (total < BigInt(count)) throw new Error("size too small for that many slices");
  const w = Array.from({ length: count }, () => 0.5 + rand());
  const sum = w.reduce((a, b) => a + b, 0);
  const SCALE = 1_000_000n;
  const parts = w.map((x) => (total * BigInt(Math.max(1, Math.floor((x / sum) * 1_000_000)))) / SCALE);
  let used = parts.reduce((a, b) => a + b, 0n);
  // Put the rounding remainder on the largest part; make sure no part is zero.
  for (let i = 0; i < parts.length; i++) if (parts[i] === 0n) {
    parts[i] = 1n;
    used += 1n;
  }
  const big = parts.indexOf(parts.reduce((a, b) => (b > a ? b : a)));
  parts[big] += total - used;
  if (parts.some((p) => p <= 0n)) throw new Error("could not cut that size");
  return parts;
}
