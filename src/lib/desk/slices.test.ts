import { test } from "node:test";
import assert from "node:assert/strict";
import { pad as padHex, type Hex } from "viem";
import { cutSizes, layersOf, leafOf, nodeOf, padLeafOf, priceFromHuman, priceToHuman, proofOf, quoteFor, rootOf, termsHash, TERMS_TAG, verify, ZERO_ADDRESS } from "./slices";
import { buildOrder, checkOrder, decodeTicket, encodeTicket, sliceOf, ticketFor, parseHuman } from "./order";
import { deskReport, planFills } from "./visibility";
import { reasonsOf, REASONS, splitPostCheck } from "./reasons";
import { pairPrice, presetLimit } from "./preset";
import { USDG, WETH } from "@/config/dex";
import { readFileSync } from "node:fs";

/* Vectors printed and asserted by contracts/test/LethraVectors.t.sol: the browser hashes exactly like LethraSliceMath. */
test("leaf, padding leaf, node and terms hash equal the contract's", () => {
  const s = { side: 0 as const, amount: 1_500_000_000_000_000_000n, price: 3_000n * 10n ** 6n * 10n ** 18n, taker: "0x00000000000000000000000000000000000000b0" as Hex, salt: padHex("0x07") };
  const leaf = leafOf(s);
  assert.equal(leaf, "0xed8cfde699a623bc4c6d00b7beccd19ad8134af8e606353c3b1fc984e0b038c9");
  const pad = padLeafOf(padHex("0x09"));
  assert.equal(pad, "0xc65ef741b181e6bef6103ce45dd2741d0623aeaa8074442a4a82f6fb5af76e1a");
  const node = nodeOf(leaf, pad);
  assert.equal(node, "0xca4c369ef9eeefa2f6145d2304f329fb0f6d5ed4df952167d51c39c71dae4c19");
  assert.equal(termsHash(0, 2n * 10n ** 18n, 3_000n * 10n ** 24n, node, padHex("0x0b")), "0xf6ccf9674c2557b28a10d3b672502021d6f9cd7cd141ed9c9e31c0cb979559c0");
  assert.equal(TERMS_TAG, "0x9c65661de7354aa32f924ded6573d1976caacf6a93a87e47c75ecfbc7480efab");
});

test("the vectors in the forge test are the same strings", () => {
  const sol = readFileSync(new URL("../../../contracts/test/LethraVectors.t.sol", import.meta.url), "utf8");
  for (const h of ["0xed8cfde699a623bc4c6d00b7beccd19ad8134af8e606353c3b1fc984e0b038c9", "0xf6ccf9674c2557b28a10d3b672502021d6f9cd7cd141ed9c9e31c0cb979559c0"]) assert.ok(sol.includes(h));
});

test("reason bits mirror the contract's R_* constants", () => {
  const sol = readFileSync(new URL("../../../contracts/src/LethraSealedDesk.sol", import.meta.url), "utf8");
  const found = [...sol.matchAll(/uint256 public constant (R_[A-Z_]+) = 1 << (\d+);/g)].map((m) => [m[1], Number(m[2])] as const);
  assert.equal(found.length, REASONS.length);
  for (const [name, bit] of found) assert.equal(REASONS.find((r) => r.name === name)?.bit, bit, name);
  assert.deepEqual(reasonsOf(0b101n).map((r) => r.name), ["R_NOT_FOUND", "R_EXPIRED"]);
});

test("tree, proofs and verify", () => {
  const leaves = Array.from({ length: 8 }, (_, i) => padLeafOf(padHex(`0x${(i + 1).toString(16)}` as Hex)));
  const root = rootOf(leaves);
  for (let i = 0; i < 8; i++) assert.ok(verify(proofOf(leaves, i), root, leaves[i]));
  assert.ok(!verify(proofOf(leaves, 1), root, leaves[0]));
  assert.throws(() => layersOf(leaves.slice(0, 3)));
});

test("prices and quotes", () => {
  const p = priceFromHuman("3000.5", USDG.decimals);
  assert.equal(p, 3_000_500_000n * 10n ** 18n);
  assert.equal(priceToHuman(p, USDG.decimals), "3000.5");
  assert.equal(quoteFor(2n * 10n ** 18n, p, 10n ** 18n, false), 6_001_000_000n);
  assert.equal(quoteFor(1n, 15n * 10n ** 17n, 1n, true), 2n);
  assert.equal(quoteFor(1n, 15n * 10n ** 17n, 1n, false), 1n);
  assert.equal(parseHuman("1.25", 6), 1_250_000n);
  assert.throws(() => parseHuman("1.2.3", 6));
  assert.throws(() => parseHuman("0.1234567", 6));
});

test("cutSizes adds up exactly with uneven positive parts", () => {
  let x = 0.37;
  const rand = () => (x = (x * 9301 + 49297) % 233280 / 233280);
  for (const n of [1, 2, 3, 5, 8]) {
    const total = 7_777_777_777_777_777_777n;
    const parts = cutSizes(total, n, rand);
    assert.equal(parts.length, n);
    assert.equal(parts.reduce((a, b) => a + b, 0n), total);
    assert.ok(parts.every((p) => p > 0n));
  }
  assert.throws(() => cutSizes(2n, 3, rand));
});

const seeded = () => {
  let x = 7;
  return {
    random32: () => {
      const b = new Uint8Array(32);
      for (let i = 0; i < 32; i++) b[i] = (x = (x * 1103515245 + 12345) & 0x7fffffff) & 0xff;
      return b;
    },
    rand: () => ((x = (x * 1103515245 + 12345) & 0x7fffffff) % 10000) / 10000,
  };
};

test("a built order checks out against itself, and tickets carry one slice only", () => {
  const r = seeded();
  const o = buildOrder(
    { base: WETH, quote: USDG, side: 0, size: "2.5", limit: "3100", slices: 3, padPct: 20, decoy: "500", hours: 24, now: 1_800_000_000, chainId: 4663, desk: "0x00000000000000000000000000000000000000d5" },
    r.random32,
    r.rand,
  );
  assert.ok(checkOrder(o).ok, checkOrder(o).problems.join(";"));
  assert.equal(o.slices.length, 3);
  assert.equal(o.pads.length, 5);
  assert.equal(o.baseCover, (25n * 10n ** 17n + 5n * 10n ** 17n).toString());
  assert.equal(o.quoteCover, "500000000");
  assert.equal(o.expiry, 1_800_000_000 + 86_400);
  // Tampering is caught.
  assert.ok(!checkOrder({ ...o, size: "1" }).ok);
  assert.ok(!checkOrder({ ...o, slices: o.slices.map((s, i) => (i === 0 ? { ...s, amount: "1" } : s)) }).ok);
  // Ticket
  assert.throws(() => ticketFor(o, 0));
  const posted = { ...o, id: 4 };
  const t = ticketFor(posted, 1);
  const back = decodeTicket(encodeTicket(t));
  assert.deepEqual(back, t);
  assert.ok(verify(back.proof, o.root, leafOf(sliceOf({ ...back.slice, position: 0 }))));
  assert.throws(() => decodeTicket("bm90IGEgdGlja2V0"));
  assert.equal(back.slice.taker, ZERO_ADDRESS);
});

test("buy orders cover the quote at the limit (rounded up) plus padding", () => {
  const r = seeded();
  const o = buildOrder({ base: WETH, quote: USDG, side: 1, size: "1", limit: "2999.999999", slices: 2, padPct: 0, decoy: "", hours: 2, now: 1, chainId: 4663, desk: "0x00000000000000000000000000000000000000d5" }, r.random32, r.rand);
  assert.equal(o.quoteCover, "2999999999");
  assert.equal(o.baseCover, "0");
  assert.ok(checkOrder(o).ok);
});

test("visibility: before signing nobody else sees anything; fills reveal touched slices only", () => {
  const r = seeded();
  const o = buildOrder({ base: WETH, quote: USDG, side: 0, size: "3", limit: "3000", slices: 3, padPct: 10, decoy: "100", hours: 24, now: 1, chainId: 4663, desk: "0x00000000000000000000000000000000000000d5" }, r.random32, r.rand);
  const first = BigInt(o.slices[0].amount);
  const rep = deskReport(o, first - 1n);
  const draft = rep.stages[0];
  assert.ok(draft.rows.every((x) => !x.cells[1].shown && !x.cells[2].shown));
  const inBlock = rep.stages[2];
  assert.equal(inBlock.rows.find((x) => x.field === "Total size")!.cells[2].shown, false);
  assert.equal(inBlock.rows.find((x) => x.field === "Side")!.cells[2].shown, false); // both tokens covered
  const filled = rep.stages[3];
  assert.equal(filled.rows.filter((x) => x.field.startsWith("Slice touched")).length, 1);
  assert.equal(filled.rows.find((x) => x.field === "Remaining")!.cells[2].shown, false);
  // Token symbols keep their case inside the lower-cased bound ("at most 3.3 WETH", never "weth").
  const bound = filled.rows.find((x) => x.field === "Total size")!.cells[2].text;
  assert.match(bound, /; at most [\d.]+ WETH \(the base cover\)$/);
  assert.equal(filled.rows.find((x) => x.field === "Side")!.cells[2].shown, true);
  assert.equal(planFills(o, BigInt(o.size)).length, 3);
  const full = deskReport(o, BigInt(o.size)).stages[3];
  assert.equal(full.rows.find((x) => x.field === "Total size")!.cells[2].shown, true);
});

test("checkPost split: order refusals always show, wallet refusals only for a real address", () => {
  const bits = (1n << 18n) | (1n << 19n) | (1n << 20n); // bad expiry + owner funds + owner allowance
  const anon = splitPostCheck(bits, false);
  assert.deepEqual(anon.order.map((r) => r.name), ["R_BAD_EXPIRY"]);
  assert.deepEqual(anon.wallet, []);
  const real = splitPostCheck(bits, true);
  assert.deepEqual(real.wallet.map((r) => r.name), ["R_OWNER_FUNDS", "R_OWNER_ALLOWANCE"]);
  assert.deepEqual(splitPostCheck(0n, true), { order: [], wallet: [] });
});

test("preset limit: pool reserves first, then the ETH/USD feed, else empty and said so", () => {
  // Reserves read on chain 2 Dec 2026: 95.605 WETH (token0) and 160,617.01 USDG (token1).
  const raw = "0x" + "0000000000000000000000000000000000000000000000052ec99540d82e188f" + "00000000000000000000000000000000000000000000000000000025658520d5" + "000000000000000000000000000000000000000000000000000000006b1021e0";
  const p = pairPrice(raw, 128_000_000)!;
  assert.ok(p.price > 1679.99 && p.price < 1680.01, String(p.price));
  const fromPool = presetLimit({ wethUsdg: p, ethUsd: { price: 9999 } });
  assert.equal(fromPool.source, "pool");
  assert.equal(fromPool.limit, "1680");
  assert.match(fromPool.text, /Uniswap V2 WETH\/USDG pool: 1,680\.00 USDG per WETH at block 128,000,000/);
  const fromFeed = presetLimit({ wethUsdg: null, ethUsd: { price: 1679.27 } });
  assert.deepEqual([fromFeed.source, fromFeed.limit], ["feed", "1679"]);
  assert.match(fromFeed.text, /Chainlink ETH\/USD/);
  const none = presetLimit(null);
  assert.deepEqual([none.source, none.limit], ["none", ""]);
  assert.equal(pairPrice("0x", 1), null);
  assert.equal(pairPrice("0x" + "0".repeat(192), 1), null);
});
