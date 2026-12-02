import { test } from "node:test";
import assert from "node:assert/strict";
import { keccak256, toBytes, toFunctionSelector, type Hex } from "viem";
import fx from "./fixtures/swaps-1dec.json";
import { decodeSwap, decodeV3Path } from "./decode";
import { flowsOf, poolSwaps } from "./logs";
import { swapFacts, swapReport } from "./visibility";
import { TOPICS, WETH, USDG } from "@/config/dex";
import type { SwapView } from "./types";
import { jsonish } from "./types";
import { tokenLabel } from "./symbol";

/* Real Robinhood Chain swaps captured on 1 Dec 2026 (src/lib/swap/fixtures/swaps-1dec.json): calldata + receipt logs. */
type Fx = { hash: string; from: string; to: string; value: string; input: Hex; blockNumber: string; logs: { address: string; topics: string[]; data: string; logIndex: string }[] };
const all = fx as Fx[];
const by = (to: string, sel: string) => all.find((t) => t.to.startsWith(to) && t.input.startsWith(sel))!;

test("event topics are the keccak of their signatures", () => {
  assert.equal(TOPICS.transfer, keccak256(toBytes("Transfer(address,address,uint256)")));
  assert.equal(TOPICS.v2Swap, keccak256(toBytes("Swap(address,uint256,uint256,uint256,uint256,address)")));
  assert.equal(TOPICS.v3Swap, keccak256(toBytes("Swap(address,address,int256,int256,uint160,uint128,int24)")));
  assert.equal(TOPICS.v4Swap, keccak256(toBytes("Swap(bytes32,address,int128,int128,uint160,uint128,int24,uint24)")));
  assert.equal(TOPICS.wethDeposit, keccak256(toBytes("Deposit(address,uint256)")));
  assert.equal(TOPICS.wethWithdrawal, keccak256(toBytes("Withdrawal(address,uint256)")));
});

test("router selectors in the fixtures match the decoded function names", () => {
  assert.equal(toFunctionSelector("swapExactETHForTokens(uint256,address[],address,uint256)"), "0x7ff36ab5");
  assert.equal(toFunctionSelector("execute(bytes,bytes[],uint256)"), "0x3593564c");
  assert.equal(toFunctionSelector("multicall(uint256,bytes[])"), "0x5ae401dc");
  assert.equal(toFunctionSelector("exactInputSingle((address,address,uint24,address,uint256,uint256,uint160))"), "0x04e45aaf");
});

test("V2 router: ETH in, exact input and minimum out are public", () => {
  const t = by("0x89e5", "0x7ff36ab5");
  const d = decodeSwap(t.to, t.input, BigInt(t.value));
  assert.equal(d.fn, "swapExactETHForTokens");
  assert.equal(d.legs[0].path[0], WETH.address);
  assert.equal(d.legs[0].amountIn, BigInt(t.value));
  assert.ok((d.legs[0].amountOutMin ?? 0n) > 0n);
  assert.ok(d.deadline && d.deadline > 1_700_000_000n);
});

test("SwapRouter02 multicall: inner exactInputSingle is found, USDG minimum read", () => {
  const t = by("0xcaf6", "0x5ae401dc");
  const d = decodeSwap(t.to, t.input, BigInt(t.value));
  assert.equal(d.fn, "multicall");
  assert.equal(d.legs.length, 1);
  assert.equal(d.legs[0].path.at(-1), USDG.address);
  assert.equal(d.legs[0].amountOutMin, 2_000_000n);
});

test("Universal Router: v4 single swap reads pool key, amount and limits", () => {
  const t = all.find((x) => x.to.startsWith("0x8876") && x.input.startsWith("0x3593564c") && decodeSwap(x.to, x.input, BigInt(x.value)).legs[0]?.venue === "v4 pools" && decodeSwap(x.to, x.input, BigInt(x.value)).legs[0]?.amountIn !== undefined)!;
  const d = decodeSwap(t.to, t.input, BigInt(t.value));
  const leg = d.legs[0];
  assert.equal(leg.venue, "v4 pools");
  assert.ok(leg.amountIn! > 0n);
  assert.ok(d.limits.some((l) => l.kind === "settle-max"));
  assert.ok(d.limits.some((l) => l.kind === "take-min"));
});

test("unknown targets are described, never guessed", () => {
  const d = decodeSwap("0x000000000000000000000000000000000000dead", "0x12345678", 0n);
  assert.equal(d.router, null);
  assert.equal(d.legs.length, 0);
  assert.match(d.notes[0], /not one of the routers/);
  const junk = decodeSwap(all[0].to, "0xdeadbeef00", 0n);
  assert.equal(junk.legs.length, 0);
  assert.match(junk.notes[0], /not one this page decodes/);
});

test("V3 path bytes decode to tokens and fees", () => {
  const p = `0x${WETH.address.slice(2)}0001f4${USDG.address.slice(2)}` as Hex;
  assert.deepEqual(decodeV3Path(p), { tokens: [WETH.address, USDG.address], fees: [500] });
});

test("every fixture has a pool swap event and a sender flow; the report shows the limit to the public once in a block", () => {
  for (const t of all) {
    assert.ok(poolSwaps(t.logs).length > 0, t.hash);
    const d = decodeSwap(t.to, t.input, BigInt(t.value));
    const flows = flowsOf(t.logs, t.from);
    const view: SwapView = {
      hash: t.hash,
      block: Number(BigInt(t.blockNumber)),
      time: null,
      from: t.from,
      to: t.to,
      value: BigInt(t.value).toString(),
      status: "success",
      gasUsed: null,
      inputBytes: (t.input.length - 2) / 2,
      decoded: jsonish(d),
      swaps: poolSwaps(t.logs),
      flows: flows.map((f) => ({ token: f.token, net: f.net.toString(), in: f.in.toString(), out: f.out.toString() })),
      unwrapped: "0",
      tokens: {},
      readAt: 0,
    };
    const f = swapFacts(view);
    assert.notEqual(f.direction, "Not decoded", t.hash);
    // No symbols were read for this view: unknown tokens show as a short address, never as "?".
    assert.ok(!/(^|\s)\?(\s|$)/.test(f.direction), `${t.hash}: ${f.direction}`);
    const r = swapReport(view);
    const before = r.stages[0].rows.find((x) => x.field === "Your limit (minimum out)")!;
    const after = r.stages[2].rows.find((x) => x.field === "Your limit (minimum out)")!;
    assert.equal(before.cells[2].shown, false);
    assert.equal(after.cells[2].shown, true);
  }
});

test("token label: the symbol when readable, otherwise a short address (never a bare ?)", () => {
  const a = "0x5FC5360D0400A0FD4F2AF552ADD042D716F1D168";
  assert.equal(tokenLabel(a, "USDG"), "USDG");
  assert.equal(tokenLabel(a, "?"), "0x5fc5…d168");
  assert.equal(tokenLabel(a, ""), "0x5fc5…d168");
  assert.equal(tokenLabel(a, null), "0x5fc5…d168");
  assert.equal(tokenLabel(a, "\u0000\u0001"), "0x5fc5…d168");
  assert.equal(tokenLabel(a, "A_VERY_LONG_SYMBOL_NAME_HERE"), "A_VERY_LONG_SYMB");
});
