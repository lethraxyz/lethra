"use client";

import { CHAIN, explorerAddress } from "@/config/brand";
import { CONTRACTS, deskLive } from "@/config/contracts";
import type { DeskView } from "@/lib/desk/types";
import { rawText } from "@/lib/format";
import { useJson } from "@/lib/useJson";

/* Reserves: what the desk holds against what it owes, per token, each figure with the call it was read with. */
export function ReservesApp() {
  const desk = useJson<DeskView>(deskLive() ? "/api/desk" : null, 30_000);
  const d = desk.data && desk.data.deployed ? desk.data : null;
  return (
    <div className="wrap grid grid-cols-1 gap-8 pb-24">
      {!deskLive() ? (
        <p className="note warn">The desk is not deployed yet, so it holds nothing and owes nothing. Once it is, this page reads it each time it opens.</p>
      ) : !d ? (
        <p className="cm">// {desk.error ?? "reading the desk…"}</p>
      ) : (
        <>
          <p className="cm m-0" data-testid="reserves-read">
            // read at {new Date(d.readAt).toISOString().slice(11, 19)} UTC, {CHAIN.name} block {d.head.toLocaleString("en-US")}, desk{" "}
            <a className="ulink" href={explorerAddress(CONTRACTS.desk)} target="_blank" rel="noreferrer">{CONTRACTS.desk}</a>
          </p>
          {d.reserves.length === 0 ? <p className="body">No token has ever been escrowed.</p> : null}
          {d.reserves.map((r) => {
            const held = r.held === null ? null : BigInt(r.held);
            const esc = r.escrowed === null ? null : BigInt(r.escrowed);
            const open = BigInt(r.openCover);
            const extra = held !== null && esc !== null ? held - esc : null;
            const dec = r.decimals ?? 18;
            return (
              <section key={r.token} className="ed" data-testid="reserve">
                <div className="bar"><span className="tab" aria-selected="true"><i /><span className="nm">{r.symbol}</span> {r.token}</span></div>
                <ol className="lines">
                  <li><span className="flex flex-wrap justify-between gap-3"><span>{r.symbol} the desk holds <span className="cm sm">{r.symbol}.balanceOf(desk)</span></span><span className="mono">{held === null ? "—" : rawText(held, dec, 8)}</span></span></li>
                  <li><span className="flex flex-wrap justify-between gap-3"><span>Owed to open orders, as the contract counts it <span className="cm sm">desk.escrowed({r.symbol})</span></span><span className="mono">{esc === null ? "—" : rawText(esc, dec, 8)}</span></span></li>
                  <li><span className="flex flex-wrap justify-between gap-3"><span>Sum of open orders&apos; covers <span className="cm sm">Σ getOrder(id).cover, open orders</span></span><span className="mono">{rawText(open, dec, 8)}</span></span></li>
                  <li><span className="flex flex-wrap justify-between gap-3"><span>Held beyond what is owed <span className="cm sm">balance − escrowed</span></span><span className={`mono ${extra !== null && extra < 0n ? "text-[var(--bad)]" : "flare"}`}>{extra === null ? "—" : `${extra >= 0n ? "+" : ""}${rawText(extra, dec, 8)}`}</span></span></li>
                  <li><span className="cm">// {esc !== null && esc === open ? "escrowed equals the sum of open covers, as the contract keeps it" : "escrowed and the open covers differ: some orders could not be read"}{extra !== null && extra > 0n ? "; anything above is tokens sent to the desk directly, owed to nobody and movable by nobody" : ""}</span></li>
                </ol>
              </section>
            );
          })}
        </>
      )}
      <section className="panel">
        <p className="cm m-0">// why the numbers must line up</p>
        <p className="body mt-3 text-[15px]">
          The desk adds a cover to escrowed() when it pulls it at post(), subtracts exactly what leaves at each fill and returns the rest at cancel(). A token
          that delivers less than asked is refused, so the balance can never fall below escrowed(). No function pays anyone except a counterparty at the
          owner&apos;s own slice price, or the owner at cancel. There is no admin and no fee.
        </p>
      </section>
    </div>
  );
}
