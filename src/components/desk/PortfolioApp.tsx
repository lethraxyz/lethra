"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CHAIN, explorerTx, shortAddress } from "@/config/brand";
import { deskLive } from "@/config/contracts";
import { DEFAULT_PAIR } from "@/config/dex";
import { balanceOf } from "@/lib/desk/client";
import { priceToHuman } from "@/lib/desk/slices";
import type { DeskView } from "@/lib/desk/types";
import { rawText } from "@/lib/format";
import { useJson } from "@/lib/useJson";
import { useWallet } from "@/components/wallet/WalletProvider";
import { useWalletModal } from "@/components/wallet/WalletButton";
import { useOrders } from "@/components/desk/useOrders";

/*
 * Portfolio: what the connected wallet holds and did on the desk (read from the chain), next to the sealed orders this
 * browser holds (the only place their slices and terms exist).
 */
export function PortfolioApp() {
  const wallet = useWallet();
  const { open } = useWalletModal();
  const orders = useOrders();
  const desk = useJson<DeskView>(deskLive() && wallet.address ? "/api/desk" : null, 30_000);
  const [bal, setBal] = useState<{ base: bigint | null; quote: bigint | null }>({ base: null, quote: null });
  const addr = wallet.address?.toLowerCase() ?? null;
  useEffect(() => {
    if (!addr) return;
    Promise.all([balanceOf(DEFAULT_PAIR.base.address, addr).catch(() => null), balanceOf(DEFAULT_PAIR.quote.address, addr).catch(() => null)]).then(([b, q]) => setBal({ base: b, quote: q }));
  }, [addr]);
  const d = desk.data && desk.data.deployed ? desk.data : null;
  const mine = d && addr ? d.orders.filter((o) => o.owner === addr) : [];
  const asTaker = d && addr ? d.fills.filter((f) => f.taker === addr) : [];
  const onMine = d && addr ? d.fills.filter((f) => mine.some((o) => o.id === f.id)) : [];
  return (
    <div className="wrap grid grid-cols-1 gap-8 pb-24">
      {!addr ? (
        <div className="panel flex flex-wrap items-center justify-between gap-4">
          <p className="body m-0">Connect a wallet to read its balances and its orders and fills on the desk. The sealed orders kept in this browser are listed below either way.</p>
          <button type="button" className="btn sm" onClick={open}>Connect</button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4" data-rows>
          <div className="panel"><p className="cm m-0">// wallet</p><p className="mono mt-2 text-[15px]">{shortAddress(addr, 8, 6)}</p></div>
          <div className="panel"><p className="cm m-0">// ETH (gas)</p><p className="h3 mt-2">{wallet.balance ? rawText(BigInt(wallet.balance), 18, 5) : "…"}</p></div>
          <div className="panel"><p className="cm m-0">// {DEFAULT_PAIR.base.symbol}</p><p className="h3 mt-2">{bal.base === null ? "…" : rawText(bal.base, DEFAULT_PAIR.base.decimals, 5)}</p></div>
          <div className="panel"><p className="cm m-0">// {DEFAULT_PAIR.quote.symbol}</p><p className="h3 mt-2">{bal.quote === null ? "…" : rawText(bal.quote, DEFAULT_PAIR.quote.decimals, 4)}</p></div>
        </div>
      )}

      <section className="ed" aria-label="Orders on the desk">
        <div className="bar"><span className="tab" aria-selected="true"><i /><span className="nm">on chain</span> orders + fills</span></div>
        <div className="p-5 md:p-7">
          {!deskLive() ? (
            <p className="body m-0">The desk contract is not deployed yet, so no wallet has orders or fills on it.</p>
          ) : !addr ? (
            <p className="body m-0">Connect to read this wallet&apos;s orders and fills.</p>
          ) : !d ? (
            <p className="cm m-0">// {desk.error ?? "reading the desk…"}</p>
          ) : (
            <div className="grid grid-cols-1 gap-6">
              <p className="body m-0">{mine.length} order(s) owned, {onMine.length} fill(s) on them, {asTaker.length} fill(s) made as a counterparty.</p>
              {[...mine.map((o) => ({ k: `o${o.id}`, t: `order #${o.id}: cover ${rawText(o.baseCover, d.tokens[o.base]?.decimals ?? 18, 5)} ${d.tokens[o.base]?.symbol} + ${rawText(o.quoteCover, d.tokens[o.quote]?.decimals ?? 6, 4)} ${d.tokens[o.quote]?.symbol}, ${o.fills} fill(s), ${o.open ? "open" : "closed"}`, tx: o.postTx })),
                ...asTaker.map((f) => ({ k: `f${f.tx}${f.fillNo}`, t: `you filled ${rawText(f.amount, 18, 6)} at ${priceToHuman(BigInt(f.price), 6, 4)} on order #${f.id}`, tx: f.tx }))].map((r) => (
                <p key={r.k} className="cm m-0">// {r.t} {r.tx ? <a className="ulink" href={explorerTx(r.tx)} target="_blank" rel="noreferrer">tx ↗</a> : null}</p>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="ed" aria-label="Sealed orders in this browser">
        <div className="bar"><span className="tab" aria-selected="true"><i /><span className="nm">this browser</span> sealed orders</span></div>
        <div className="p-5 md:p-7">
          {orders.length === 0 ? (
            <p className="body m-0">
              None. <Link className="ulink" href="/spot">Seal one on Spot</Link>: its slices and terms are kept only here.
            </p>
          ) : (
            <div className="scroll-x">
              <table className="tbl">
                <thead><tr><th>order</th><th>side</th><th className="num">size</th><th className="num">limit</th><th className="num">slices</th><th>state</th></tr></thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o.root}>
                      <td className="mono text-[12px]">{o.id ? `#${o.id}` : shortAddress(o.root, 8, 4)}</td>
                      <td>{o.side === 0 ? "sell" : "buy"} {o.base.symbol}</td>
                      <td className="num">{rawText(o.size, o.base.decimals, 6)}</td>
                      <td className="num">{priceToHuman(BigInt(o.limit), o.quote.decimals, 4)}</td>
                      <td className="num">{o.slices.length}</td>
                      <td>{o.id ? <span className="tag live">posted</span> : <span className="tag">not posted</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="cm sm mt-4">// held in this browser&apos;s storage on {CHAIN.name} chain {CHAIN.id}; copy an order&apos;s JSON from Spot to keep it elsewhere</p>
        </div>
      </section>
    </div>
  );
}
