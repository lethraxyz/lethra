"use client";

import { useState } from "react";
import { CHAIN, explorerAddress, explorerTx, shortAddress } from "@/config/brand";
import { CONTRACTS, deskLive } from "@/config/contracts";
import { checkOrder, decodeTicket, sliceOf, type SealedOrder } from "@/lib/desk/order";
import { getOrder } from "@/lib/desk/client";
import { leafOf, priceToHuman, verify } from "@/lib/desk/slices";
import type { DeskView } from "@/lib/desk/types";
import { rawText } from "@/lib/format";
import { useJson } from "@/lib/useJson";

/*
 * Proof: every fill on the desk with its transaction, how to check one yourself on the explorer, and two checks that run in
 * this browser: open your own order's terms against the chain, and check a slice ticket against its order's root.
 */
export function ProofApp() {
  const desk = useJson<DeskView>(deskLive() ? "/api/desk" : null, 30_000);
  const d = desk.data && desk.data.deployed ? desk.data : null;
  return (
    <div className="wrap grid grid-cols-1 gap-8 pb-24">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4" data-rows>
        {[
          ["orders posted", d ? d.orderCount : null],
          ["fills", d ? d.fills.length : null],
          ["cancels", d ? d.cancels.length : null],
          ["open now", d ? d.orders.filter((o) => o.open).length : null],
        ].map(([k, v]) => (
          <div key={String(k)} className="panel">
            <p className="cm m-0">// {k}</p>
            <p className="h3 mt-2" data-testid={`proof-${String(k).replace(/\s/g, "-")}`}>{deskLive() ? (v === null ? "…" : String(v)) : "—"}</p>
          </div>
        ))}
      </div>
      {!deskLive() ? <p className="note warn">The desk is not deployed yet: no fills exist. The two checks below work on any order you hold.</p> : null}
      <section className="ed" aria-label="Fills">
        <div className="bar"><span className="tab" aria-selected="true"><i /><span className="nm">receipts</span> Filled events</span></div>
        <div className="scroll-x">
          <table className="tbl">
            <thead><tr><th>order</th><th>fill</th><th>block</th><th>side</th><th className="num">amount</th><th className="num">price</th><th className="num">quote moved</th><th>counterparty</th><th>tx</th></tr></thead>
            <tbody>
              {d?.fills.slice(0, 50).map((f) => {
                const o = d.orders.find((x) => x.id === f.id);
                const b = o ? d.tokens[o.base] : undefined;
                const q = o ? d.tokens[o.quote] : undefined;
                return (
                  <tr key={f.tx + f.fillNo}>
                    <td className="mono">#{f.id}</td>
                    <td className="num">{f.fillNo}</td>
                    <td className="num">{f.block.toLocaleString("en-US")}</td>
                    <td>{f.side === 0 ? "owner sold" : "owner bought"}</td>
                    <td className="num">{rawText(f.amount, b?.decimals ?? 18, 6)} {b?.symbol}</td>
                    <td className="num">{priceToHuman(BigInt(f.price), q?.decimals ?? 6, 4)}</td>
                    <td className="num">{rawText(f.quoteAmount, q?.decimals ?? 6, 4)} {q?.symbol}</td>
                    <td className="mono text-[12px]">{shortAddress(f.taker)}</td>
                    <td><a className="ulink" href={explorerTx(f.tx)} target="_blank" rel="noreferrer">↗</a></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {d && d.fills.length === 0 ? (
            <p className="body p-5" data-testid="proof-none">
              {d.orderCount === 0
                ? `No fill yet: no order has been posted on the desk since its deploy block ${d.deployBlock.toLocaleString("en-US")}. Fills appear here as they happen.`
                : "No fill yet. Fills appear here as they happen."}
            </p>
          ) : null}
        </div>
      </section>
      <section className="panel">
        <p className="cm m-0">// check a fill yourself, without asking anyone</p>
        <ol className="mt-3 grid grid-cols-1 gap-2 pl-5 text-[15px] text-[var(--muted)]">
          <li>Open the desk&apos;s event list on the explorer: {deskLive() ? <a className="ulink" href={`${explorerAddress(CONTRACTS.desk)}?tab=logs`} target="_blank" rel="noreferrer">{shortAddress(CONTRACTS.desk)} logs ↗</a> : "(not deployed yet)"}.</li>
          <li>A Filled event names the order id, the counterparty, the slice leaf, the amount, the price and the quote moved. Its transaction&apos;s input carries the slice and its Merkle proof.</li>
          <li>Hash the slice (leaf = keccak256(0x00 ‖ keccak256(abi.encode(side, amount, price, taker, salt)))) and fold the proof with sorted pairs (0x01 ‖ a ‖ b): you reach the root stored in the Posted event. The contract refused the fill otherwise.</li>
        </ol>
      </section>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <OpenTerms />
        <CheckTicket />
      </div>
    </div>
  );
}

function OpenTerms() {
  const [text, setText] = useState("");
  const [out, setOut] = useState<{ ok: boolean; lines: string[] } | null>(null);
  const run = async () => {
    try {
      const o = JSON.parse(text) as SealedOrder;
      const c = checkOrder(o);
      const lines = [...c.problems];
      if (c.ok) lines.push(`Slices, padding, root and terms hash agree: ${o.side === 0 ? "sell" : "buy"} ${rawText(o.size, o.base.decimals, 6)} ${o.base.symbol}, limit ${priceToHuman(BigInt(o.limit), o.quote.decimals, 4)} ${o.quote.symbol}, ${o.slices.length} slices.`);
      let chainOk = true;
      if (o.id && deskLive()) {
        const on = await getOrder(o.id);
        const same = on.root.toLowerCase() === o.root.toLowerCase() && on.termsHash.toLowerCase() === o.termsHash.toLowerCase();
        chainOk = same;
        lines.push(same ? `Order #${o.id} on ${CHAIN.name} stores this root and terms hash.` : `Order #${o.id} on chain stores a different root or terms hash.`);
      } else lines.push(o.id ? "The desk is not deployed in this build, so the chain was not compared." : "This order was not posted, so there is nothing on chain to compare.");
      setOut({ ok: c.ok && chainOk, lines });
    } catch (e) {
      setOut({ ok: false, lines: [e instanceof Error ? e.message : "Not an order JSON."] });
    }
  };
  return (
    <section className="ed" aria-label="Open your order terms">
      <div className="bar"><span className="tab" aria-selected="true"><i /><span className="nm">open terms</span> in this browser</span></div>
      <div className="grid grid-cols-1 gap-3 p-5">
        <p className="body m-0 text-[15px]">Paste an order JSON copied from Spot. The check runs here; the only network read is getOrder(id), which is public anyway.</p>
        <textarea className="inp" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder='{"v":1,…}' spellCheck={false} data-testid="terms-input" />
        <button type="button" className="btn sm w-fit" onClick={run} data-testid="terms-run">Check it</button>
        {out ? <div className={`note ${out.ok ? "good" : "bad"}`} data-testid="terms-out">{out.lines.map((l) => <p key={l} className="m-0">{l}</p>)}</div> : null}
      </div>
    </section>
  );
}

function CheckTicket() {
  const [text, setText] = useState("");
  const [out, setOut] = useState<{ ok: boolean; text: string } | null>(null);
  const run = async () => {
    try {
      const raw = text.includes("ticket=") ? new URL(text.trim()).searchParams.get("ticket") ?? "" : text.trim();
      const t = decodeTicket(raw);
      const leaf = leafOf(sliceOf({ ...t.slice, position: 0 }));
      if (!deskLive()) return setOut({ ok: false, text: `Ticket for order #${t.id}, leaf ${leaf.slice(0, 18)}…. The desk is not deployed in this build, so its root cannot be read.` });
      const on = await getOrder(t.id);
      const ok = verify(t.proof, on.root, leaf);
      setOut({ ok, text: ok ? `This slice is part of order #${t.id}: its proof folds to the root stored on chain.` : `This slice does not belong to order #${t.id}.` });
    } catch (e) {
      setOut({ ok: false, text: e instanceof Error ? e.message : String(e) });
    }
  };
  return (
    <section className="ed" aria-label="Check a slice ticket">
      <div className="bar"><span className="tab" aria-selected="true"><i /><span className="nm">check ticket</span> in this browser</span></div>
      <div className="grid grid-cols-1 gap-3 p-5">
        <p className="body m-0 text-[15px]">Paste a slice ticket link. The leaf and the proof are checked against the order&apos;s root read from the chain.</p>
        <input className="inp" value={text} onChange={(e) => setText(e.target.value)} placeholder="https://…/spot?ticket=…" spellCheck={false} />
        <button type="button" className="btn sm w-fit" onClick={run}>Check it</button>
        {out ? <p className={`note ${out.ok ? "good" : "bad"}`}>{out.text}</p> : null}
      </div>
    </section>
  );
}
