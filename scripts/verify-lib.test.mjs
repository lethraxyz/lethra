import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { expectedRuntime, verifyDeployment } from "./verify-lib.mjs";

const A = (n) => `0x${n.toString(16).padStart(40, "0")}`;
const INDEX = A(0x1d3);
const TX1 = `0x${"ab".repeat(32)}`;
const ART = JSON.parse(readFileSync(new URL("../src/lib/contracts/artifacts.json", import.meta.url), "utf8")).contracts;
const R = ART.LethraSealedDesk;
const W = (n) => `0x${n.toString(16).padStart(64, "0")}`;

function chain(over = {}) {
  const codes = { [INDEX]: expectedRuntime(ART), ...over.codes };
  const txs = { [TX1]: { input: over.input ?? R.creation, to: over.to ?? null, created: over.created ?? INDEX, status: over.status ?? "0x1" } };
  return async (method, params) => {
    if (method === "eth_chainId") return over.chainId ?? "0x1237";
    if (method === "eth_getCode") return codes[params[0]] ?? "0x";
    if (method === "eth_call") return params[0].data === "0x2ba2a665" ? (over.head ?? W(7776000)) : W(3);
    if (method === "eth_getTransactionByHash") return txs[params[0]] ? { input: txs[params[0]].input, to: txs[params[0]].to } : null;
    if (method === "eth_getTransactionReceipt") return txs[params[0]] ? { status: txs[params[0]].status, contractAddress: txs[params[0]].created } : null;
    throw new Error(method);
  };
}
const run = (over = {}, args = {}) => verifyDeployment({ index: INDEX, indexTx: TX1, rpc: chain(over), ART, ...args });

test("LethraSealedDesk has no immutables (runtime must match byte for byte)", () => {
  assert.equal(R.immutables.length, 0);
});

test("a faithful deployment matches", async () => {
  const r = await run();
  assert.equal(r.ok, true, r.lines.join("\n"));
  assert.equal(r.lines.filter((l) => l.startsWith("OK")).length, 4);
});

test("wrong chain, wrong code, dead views, wrong tx or no tx fail", async () => {
  assert.equal((await run({ chainId: "0x1" })).ok, false);
  assert.equal((await run({ codes: { [INDEX]: "0x6000" } })).ok, false);
  assert.equal((await run({ head: "0x" })).ok, false);
  assert.equal((await run({ input: R.creation + "00" })).ok, false);
  assert.equal((await run({ created: A(9) })).ok, false);
  assert.equal((await run({ status: "0x0" })).ok, false);
  assert.equal((await run({ to: A(5) })).ok, false);
  assert.equal((await run({}, { indexTx: undefined })).ok, false);
});

test("an unreachable RPC fails, never passes", async () => {
  const r = await verifyDeployment({ index: INDEX, indexTx: TX1, rpc: async () => { throw new Error("down"); }, ART });
  assert.equal(r.ok, false);
});
