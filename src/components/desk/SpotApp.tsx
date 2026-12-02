"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { formatUnits, type Hex } from "viem";
import { CHAIN, explorerTx, shortAddress } from "@/config/brand";
import { CONTRACTS, deskLive } from "@/config/contracts";
import { DEFAULT_PAIR } from "@/config/dex";
import { buildOrder, decodeTicket, encodeTicket, sliceOf, ticketFor, type SealedOrder, type Ticket } from "@/lib/desk/order";
import { leafOf, priceToHuman, quoteFor, SIDE_BUY, SIDE_SELL, type Side } from "@/lib/desk/slices";
import { deskReport } from "@/lib/desk/visibility";
import { reasonsOf, splitPostCheck } from "@/lib/desk/reasons";
import { allowanceOf, approveData, cancelData, checkCancel, checkFill, checkPost, DESK, fillData, getOrder, postData, postedId, type OnchainOrder } from "@/lib/desk/client";
import { removeOrder, upsertOrder } from "@/lib/desk/store";
import { explain, waitForReceipt } from "@/lib/client";
import { rawText } from "@/lib/format";
import { useWallet } from "@/components/wallet/WalletProvider";
import { useWalletModal } from "@/components/wallet/WalletButton";
import { VisTable, WhenGrid } from "@/components/vis/VisTable";
import { useOrders } from "@/components/desk/useOrders";
import { DeskBook } from "@/components/desk/DeskBook";
import { useCopy } from "@/components/site/CaCopy";
import { useJson } from "@/lib/useJson";
import { presetLimit, type PoolPrice } from "@/lib/desk/preset";

type ChainPrice = { wethUsdg?: PoolPrice | null; ethUsd?: { price: number } | null };

const rnd32 = () => crypto.getRandomValues(new Uint8Array(32));
const rnd = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

/** Chain time for expiry (the browser clock can be wrong); falls back to the device clock. */
async function chainNow(): Promise<number> {
  try {
    const r = await fetch("/api/chain", { cache: "no-store" });
    const j = (await r.json()) as { time?: number };
    if (j.time) return j.time;
  } catch {
    // device clock
  }
  return Math.floor(Date.now() / 1000);
}

export function SpotApp() {
  const params = useSearchParams();
  const ticketRaw = params.get("ticket");
  const orders = useOrders();
  const [sel, setSel] = useState<string | null>(null);
  const current = orders.find((o) => o.root === sel) ?? orders[0] ?? null;
  return (
    <div className="wrap grid grid-cols-1 gap-10 pb-24">
      {ticketRaw ? <TicketFill raw={ticketRaw} /> : null}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[420px_minmax(0,1fr)]">
        <Composer onBuilt={(o) => setSel(o.root)} />
        <section className="ed min-w-0" aria-label="Your sealed orders">
          <div className="bar" role="tablist">
            {orders.length === 0 ? (
              <span className="tab" aria-selected="true"><i /><span className="nm">no order yet</span> spot.sol</span>
            ) : (
              orders.slice(0, 6).map((o, i) => (
                <button key={o.root} type="button" role="tab" className="tab" aria-selected={current?.root === o.root} onClick={() => setSel(o.root)}>
                  <i />
                  <span className="nm">{o.side === SIDE_SELL ? "sell" : "buy"} {rawText(o.size, o.base.decimals, 4)} {o.base.symbol}</span>
                  {o.id ? `#${o.id}` : `draft-${i + 1}`}
                </button>
              ))
            )}
          </div>
          <div className="p-5 md:p-7">{current ? <OrderPanel key={current.root} o={current} /> : <p className="body m-0">Seal an order on the left. It is built in this browser: its slices, salts and terms stay here.</p>}</div>
        </section>
      </div>
      <DeskBook />
    </div>
  );
}

function Composer({ onBuilt }: { onBuilt: (o: SealedOrder) => void }) {
  const [side, setSide] = useState<Side>(SIDE_SELL);
  const [size, setSize] = useState("0.5");
  // The preset limit follows the live WETH/USDG price (src/lib/desk/preset.ts) until the visitor types their own.
  const chain = useJson<ChainPrice>("/api/chain", 120_000);
  const preset = useMemo(() => (chain.data || chain.error ? presetLimit(chain.data) : null), [chain.data, chain.error]);
  const [typed, setTyped] = useState<string | null>(null);
  const limit = typed ?? preset?.limit ?? "";
  const setLimit = (v: string) => setTyped(v);
  const [slices, setSlices] = useState(3);
  const [pad, setPad] = useState(20);
  const [decoy, setDecoy] = useState("25");
  const [hours, setHours] = useState(24);
  const [taker, setTaker] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const { base, quote } = DEFAULT_PAIR;
  const build = async () => {
    setErr(null);
    try {
      if (taker && !/^0x[0-9a-fA-F]{40}$/.test(taker.trim())) throw new Error("Counterparty must be an address, or empty for anyone holding a slice.");
      const o = buildOrder(
        { base, quote, side, size, limit, slices, padPct: pad, decoy, hours, taker: taker ? (taker.trim().toLowerCase() as Hex) : undefined, now: await chainNow(), chainId: CHAIN.id, desk: deskLive() ? CONTRACTS.desk : "not deployed" },
        rnd32,
        rnd,
      );
      upsertOrder(o);
      onBuilt(o);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  };
  const decoyToken = side === SIDE_SELL ? quote : base;
  return (
    <section className="ed min-w-0 self-start" aria-label="Seal an order">
      <div className="bar"><span className="tab" aria-selected="true"><i /><span className="nm">new order</span> seal.ts</span></div>
      <div className="grid grid-cols-1 gap-4 p-5 md:p-6">
        <div className="flex items-center justify-between gap-3">
          <span className="cm">// pair</span>
          <span className="mono text-[14px]">{base.symbol} / {quote.symbol}</span>
        </div>
        <div className="seg" role="group" aria-label="Side">
          <button type="button" aria-pressed={side === SIDE_SELL} onClick={() => setSide(SIDE_SELL)} data-testid="side-sell">Sell {base.symbol}</button>
          <button type="button" aria-pressed={side === SIDE_BUY} onClick={() => setSide(SIDE_BUY)} data-testid="side-buy">Buy {base.symbol}</button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="fld"><span>// size ({base.symbol})</span><input className="inp" value={size} onChange={(e) => setSize(e.target.value)} inputMode="decimal" data-testid="size" /></label>
          <label className="fld"><span>// limit ({quote.symbol} per {base.symbol})</span><input className="inp" value={limit} onChange={(e) => setLimit(e.target.value)} inputMode="decimal" placeholder={preset ? "" : "reading the pool…"} data-testid="limit" /></label>
        </div>
        {preset && typed === null ? <p className="cm sm m-0" data-testid="limit-source">// {preset.text}</p> : null}
        <label className="fld">
          <span>// slices: {slices} real, padded to 8 leaves</span>
          <input type="range" min={1} max={8} value={slices} onChange={(e) => setSlices(Number(e.target.value))} data-testid="slices" />
        </label>
        <label className="fld">
          <span>// extra {side === SIDE_SELL ? base.symbol : quote.symbol} in the cover: {pad}% (so the cover does not equal the size)</span>
          <input type="range" min={0} max={200} step={5} value={pad} onChange={(e) => setPad(Number(e.target.value))} />
        </label>
        <label className="fld">
          <span>// decoy {decoyToken.symbol} escrowed too, so the side does not show (0 = reveal the side)</span>
          <input className="inp" value={decoy} onChange={(e) => setDecoy(e.target.value)} inputMode="decimal" data-testid="decoy" />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="fld"><span>// rests for (hours)</span><input className="inp" type="number" min={1} max={2160} value={hours} onChange={(e) => setHours(Number(e.target.value))} /></label>
          <label className="fld"><span>// only this counterparty (optional)</span><input className="inp" value={taker} onChange={(e) => setTaker(e.target.value)} placeholder="anyone with a slice" spellCheck={false} /></label>
        </div>
        <button type="button" className="btn" onClick={build} data-testid="seal">Seal it in this browser</button>
        {err ? <p className="note bad" data-testid="seal-error">{err}</p> : null}
        <p className="cm sm m-0">// the cover and decoy come back in full when you cancel; you can cancel any time, before or after expiry</p>
      </div>
    </section>
  );
}

function OrderPanel({ o }: { o: SealedOrder }) {
  const size = BigInt(o.size);
  const [k, setK] = useState(400);
  const filled = (size * BigInt(k)) / 1000n;
  const report = useMemo(() => deskReport(o, filled, o.owner), [o, filled]);
  const unit = 10n ** BigInt(o.base.decimals);
  const exportJson = useCopy(JSON.stringify(o));
  return (
    <div className="grid grid-cols-1 gap-8" data-testid="order-panel">
      <ol className="lines rounded-[8px] border border-[var(--line)]">
        <li><span className="cm">// {o.id ? `order #${o.id} on chain` : "sealed in this browser, not posted"} · expires {new Date(o.expiry * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC</span></li>
        <li><span className="h3">{o.side === SIDE_SELL ? "Sell" : "Buy"} {rawText(o.size, o.base.decimals, 6)} {o.base.symbol} <em>at {o.side === SIDE_SELL ? "least" : "most"} {priceToHuman(BigInt(o.limit), o.quote.decimals, 4)} {o.quote.symbol}</em></span></li>
        <li>
          <dl className="kv">
            <dt>root</dt><dd data-testid="order-root">{o.root}</dd>
            <dt>terms hash</dt><dd>{o.termsHash}</dd>
            <dt>cover</dt><dd>{rawText(o.baseCover, o.base.decimals, 6)} {o.base.symbol} + {rawText(o.quoteCover, o.quote.decimals, 4)} {o.quote.symbol}</dd>
            <dt>slices</dt>
            <dd>
              {o.slices.map((s, i) => (
                <span key={s.salt} className="mr-3 inline-block">
                  #{i + 1} {rawText(s.amount, o.base.decimals, 5)} @ leaf {s.position}
                </span>
              ))}
              <span className="text-[var(--faint)]">+ {o.pads.length} padding leaves</span>
            </dd>
          </dl>
        </li>
      </ol>

      <div className="panel">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <p className="cm m-0">// fill X of Y: move it and watch which numbers become public</p>
          <span className="mono text-[14px]" data-testid="fill-x">
            X = {rawText(filled, o.base.decimals, 6)} of Y = {rawText(size, o.base.decimals, 6)} {o.base.symbol}
          </span>
        </div>
        <input className="mt-3" type="range" min={0} max={1000} value={k} onChange={(e) => setK(Number(e.target.value))} aria-label="Filled share" data-testid="fill-slider" />
        <div className="mt-6 grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1fr)_240px]">
          <VisTable report={report} initial={3} testid="desk-vis" />
          <div>
            <p className="cm mb-3">// when each field becomes public</p>
            <WhenGrid report={report} active={3} />
          </div>
        </div>
        <p className="cm sm mt-4">// fills take slices in the order listed; a touched slice shows its full amount and price on chain, untouched slices stay sealed. Quote moved for X at the limit: {rawText(quoteFor(filled, BigInt(o.limit), unit, o.side === SIDE_SELL), o.quote.decimals, 4)} {o.quote.symbol}.</p>
      </div>

      <PostActions o={o} />

      <div className="grid grid-cols-1 gap-2">
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn sm ghost" onClick={exportJson.copy}>{exportJson.copied ? "Copied" : "Copy the order JSON"}</button>
          {!o.id ? (
            <button type="button" className="btn sm ghost" onClick={() => removeOrder(o.root)}>Delete this draft</button>
          ) : null}
        </div>
        <p className="cm sm m-0">// keep the order JSON: it is the only copy of your slices and salts</p>
      </div>
    </div>
  );
}

function PostActions({ o }: { o: SealedOrder }) {
  const wallet = useWallet();
  const { open } = useWalletModal();
  const [msg, setMsg] = useState<{ kind: "good" | "bad" | "warn"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [bits, setBits] = useState<bigint | null>(null);
  const [onchain, setOnchain] = useState<OnchainOrder | null>(null);
  const data = postData(o);
  const live = deskLive();
  const addr = wallet.address;

  // Read-only pre-check (eth_call of checkPost, nothing is sent): for the connected wallet, or an address typed here, or,
  // with neither, the zero address so the order's own checks still show before Connect.
  const [probe, setProbe] = useState("");
  const typedAddr = /^0x[0-9a-fA-F]{40}$/.test(probe.trim()) ? probe.trim() : null;
  const who = addr ?? typedAddr;
  const [checkErr, setCheckErr] = useState(false);
  useEffect(() => {
    if (!live || o.id) return;
    let dead = false;
    checkPost(who ?? "0x0000000000000000000000000000000000000000", o)
      .then((v) => {
        if (dead) return;
        setBits(v);
        setCheckErr(false);
      })
      .catch(() => {
        if (dead) return;
        setBits(null);
        setCheckErr(true);
      });
    return () => {
      dead = true;
    };
  }, [live, who, o, busy]);
  const split = bits === null ? null : splitPostCheck(bits, Boolean(who));
  useEffect(() => {
    if (!live || !o.id) return;
    getOrder(o.id).then(setOnchain).catch(() => setOnchain(null));
  }, [live, o.id, busy]);

  const send = async (label: string, to: string, d: Hex) => {
    setBusy(true);
    setMsg({ kind: "warn", text: `${label}: confirm in your wallet…` });
    const slow = setTimeout(() => setMsg({ kind: "warn", text: `${label}: still waiting after 60 s. The wallet may not have broadcast it; check the wallet before trying again.` }), 60_000);
    try {
      const hash = await wallet.sendTransaction({ to, data: d });
      const r = await waitForReceipt(hash, 180_000);
      if (!r.ok) throw new Error(`${label} reverted.`);
      setMsg({ kind: "good", text: `${label}: done in block ${r.blockNumber.toLocaleString("en-US")}.` });
      return { hash, logs: r.logs };
    } catch (e) {
      setMsg({ kind: "bad", text: explain(e) });
      return null;
    } finally {
      clearTimeout(slow);
      setBusy(false);
    }
  };

  const approve = async (token: string, amount: bigint, symbol: string) => {
    const have = await allowanceOf(token, addr!).catch(() => 0n);
    if (have >= amount) return true;
    return Boolean(await send(`Approve ${symbol}`, token, approveData(DESK(), amount)));
  };

  const post = async () => {
    if (!addr) return open();
    if (BigInt(o.baseCover) > 0n && !(await approve(o.base.address, BigInt(o.baseCover), o.base.symbol))) return;
    if (BigInt(o.quoteCover) > 0n && !(await approve(o.quote.address, BigInt(o.quoteCover), o.quote.symbol))) return;
    const r = await send("Post", DESK(), data);
    if (!r) return;
    const id = postedId(r.logs);
    upsertOrder({ ...o, id: id ?? undefined, postTx: r.hash, owner: addr.toLowerCase() });
  };

  const cancel = async () => {
    if (!addr || !o.id) return;
    const why = await checkCancel(o.id, addr).catch(() => null);
    if (why) return setMsg({ kind: "bad", text: reasonsOf(why).map((x) => x.text).join("; ") });
    await send("Cancel", DESK(), cancelData(o.id));
  };

  return (
    <div className="grid grid-cols-1 gap-5">
      <details className="panel" open data-testid="post-precheck">
        <summary className="cursor-pointer">
          <span className="cm">// before you post: the exact call and what the desk would say about it</span>
        </summary>
        <p className="body mt-4 mb-0 text-[15px]" data-testid="post-sentence">
          Your wallet will be asked to sign one call: <code>post()</code> (selector <code>{data.slice(0, 10)}</code>) to{" "}
          {live ? <>LethraSealedDesk <code>{shortAddress(CONTRACTS.desk)}</code></> : "LethraSealedDesk (not deployed yet)"}, with {(data.length - 2) / 2} bytes of calldata
          that carry no side, size, limit or slice.
        </p>
        {live && !o.id ? (
          <div className="mt-4 grid grid-cols-1 gap-2" data-testid="post-check">
            <p className="cm sm m-0">
              // checkPost() read from the chain with eth_call, for {who ? shortAddress(who) : "no wallet yet"}; nothing is signed or sent
            </p>
            {checkErr ? (
              <p className="cm sm m-0">// the chain could not be read just now; the check runs again when you connect</p>
            ) : !split ? (
              <p className="cm sm m-0">// reading…</p>
            ) : (
              <>
                <p className={`cm sm m-0 ${split.order.length === 0 ? "flare" : ""}`} data-testid="post-check-order">
                  // the order itself (tokens, cover, root, expiry): {split.order.length === 0 ? "passes" : split.order.map((x) => x.text).join("; ")}
                </p>
                <p className={`cm sm m-0 ${who && split.wallet.length === 0 ? "flare" : ""}`} data-testid="post-check-wallet">
                  // the wallet (balance and approval of the cover):{" "}
                  {!who
                    ? "connect, or type an address below, to check it"
                    : split.wallet.length === 0
                      ? "passes"
                      : split.wallet.map((x) => (x.name === "R_OWNER_ALLOWANCE" ? `${x.text} (the post button sends the approval first)` : x.text)).join("; ")}
                </p>
              </>
            )}
            {!addr ? (
              <label className="fld max-w-[460px]">
                <span>// check another address (optional, read only)</span>
                <input className="inp" value={probe} onChange={(e) => setProbe(e.target.value)} placeholder="0x…" spellCheck={false} data-testid="post-check-address" />
              </label>
            ) : null}
          </div>
        ) : null}
        <details className="mt-4" open>
          <summary className="cursor-pointer"><span className="cm sm">// the decoded arguments and the raw calldata</span></summary>
          <dl className="kv mt-4">
            <dt>to</dt><dd>{live ? CONTRACTS.desk : "LethraSealedDesk (not deployed yet)"}</dd>
            <dt>function</dt><dd>post(base, quote, baseCover, quoteCover, root, termsHash, expiry)</dd>
            <dt>base</dt><dd>{o.base.address} ({o.base.symbol})</dd>
            <dt>quote</dt><dd>{o.quote.address} ({o.quote.symbol})</dd>
            <dt>baseCover</dt><dd>{o.baseCover}</dd>
            <dt>quoteCover</dt><dd>{o.quoteCover}</dd>
            <dt>root</dt><dd>{o.root}</dd>
            <dt>termsHash</dt><dd>{o.termsHash}</dd>
            <dt>expiry</dt><dd>{o.expiry}</dd>
          </dl>
          <pre className="code mt-4" data-testid="dry-run">{data}</pre>
        </details>
        <p className="cm sm mt-3 mb-0">// approvals for the cover come first; before the wallet opens, the site runs checkPost() again and estimates gas.</p>
      </details>

      {!live ? null : !o.id ? (
        <div className="flex flex-wrap items-center gap-3">
          {!addr ? (
            <button type="button" className="btn" onClick={open}>Connect to post</button>
          ) : !wallet.onChain ? (
            <button type="button" className="btn" onClick={wallet.switchNetwork}>Switch to {CHAIN.name}</button>
          ) : (
            <button type="button" className="btn" onClick={post} disabled={busy} data-testid="post">{busy ? "Working…" : "Approve the cover and post"}</button>
          )}

        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          <p className="body m-0">
            Order #{o.id} {onchain ? (onchain.open ? "is open" : "is closed") : ""}.{" "}
            {o.postTx ? <a className="ulink" href={explorerTx(o.postTx)} target="_blank" rel="noreferrer">post transaction ↗</a> : null}
            {onchain ? ` Cover left: ${rawText(onchain.baseCover, o.base.decimals, 6)} ${o.base.symbol} + ${rawText(onchain.quoteCover, o.quote.decimals, 4)} ${o.quote.symbol}; ${onchain.fills} fill(s).` : ""}
          </p>
          <Tickets o={o} />
          {onchain?.open && addr?.toLowerCase() === onchain.owner.toLowerCase() ? (
            <button type="button" className="btn sm line w-fit" onClick={cancel} disabled={busy} data-testid="cancel">Cancel and take the cover back</button>
          ) : null}
        </div>
      )}
      {msg ? <p className={`note ${msg.kind}`} role="status" data-testid="tx-msg">{msg.text}</p> : null}
    </div>
  );
}

function Tickets({ o }: { o: SealedOrder }) {
  return (
    <div className="panel">
      <p className="cm m-0">// slice tickets: give one to a counterparty; it can fill that slice and learns nothing about the others</p>
      <ul className="m-0 mt-3 grid list-none gap-2 p-0">
        {o.slices.map((s, i) => (
          <TicketRow key={s.salt} label={`slice #${i + 1}: ${rawText(s.amount, o.base.decimals, 6)} ${o.base.symbol} at ${priceToHuman(BigInt(s.price), o.quote.decimals, 4)}`} link={`${typeof window === "undefined" ? "" : window.location.origin}/spot?ticket=${encodeTicket(ticketFor(o, i))}`} />
        ))}
      </ul>
    </div>
  );
}

function TicketRow({ label, link }: { label: string; link: string }) {
  const c = useCopy(link);
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-2">
      <span className="text-[14px]">{label}</span>
      <button type="button" className="bl-chip" onClick={c.copy} data-testid="ticket-copy" data-link={link}>{c.copied ? "copied" : "copy ticket link"}</button>
    </li>
  );
}

function TicketFill({ raw }: { raw: string }) {
  const wallet = useWallet();
  const { open } = useWalletModal();
  const parsed = useMemo(() => {
    try {
      return { t: decodeTicket(raw), err: null as string | null };
    } catch (e) {
      return { t: null as Ticket | null, err: e instanceof Error ? e.message : String(e) };
    }
  }, [raw]);
  const { t, err } = parsed;
  const [order, setOrder] = useState<OnchainOrder | null>(null);
  const [amount, setAmount] = useState(() => (parsed.t ? formatUnits(BigInt(parsed.t.slice.amount), DEFAULT_PAIR.base.decimals) : ""));
  const [bits, setBits] = useState<{ reasons: bigint; quote: bigint } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { base, quote } = DEFAULT_PAIR;
  useEffect(() => {
    if (!t || !deskLive()) return;
    getOrder(t.id).then(setOrder).catch(() => setOrder(null));
  }, [t, busy]);
  const raw18 = (() => {
    try {
      const [w, f = ""] = amount.trim().split(".");
      return BigInt(w || "0") * 10n ** BigInt(base.decimals) + BigInt((f + "0".repeat(base.decimals)).slice(0, base.decimals) || "0");
    } catch {
      return 0n;
    }
  })();
  useEffect(() => {
    if (!t || !deskLive() || !wallet.address || raw18 === 0n) return;
    let dead = false;
    checkFill(t, raw18, wallet.address)
      .then((v) => !dead && setBits(v))
      .catch(() => !dead && setBits(null));
    return () => {
      dead = true;
    };
  }, [t, wallet.address, raw18, busy]);
  if (err) return <p className="note bad">{err}</p>;
  if (!t) return null;
  const sell = t.slice.side === SIDE_SELL;
  // Every refusal blocks the button except a missing approval, which the button sends first.
  const blocked = bits !== null && reasonsOf(bits.reasons).some((r) => r.name !== "R_TAKER_ALLOWANCE");
  const fill = async () => {
    if (!wallet.address) return open();
    if (!order) return;
    setBusy(true);
    setMsg("Confirm in your wallet…");
    try {
      const payToken = sell ? order.quote : order.base;
      const pay = sell ? (bits?.quote ?? 0n) : raw18;
      const have = await allowanceOf(payToken, wallet.address).catch(() => 0n);
      if (have < pay) {
        const h = await wallet.sendTransaction({ to: payToken, data: approveData(DESK(), pay) });
        await waitForReceipt(h, 180_000);
      }
      const h2 = await wallet.sendTransaction({ to: DESK(), data: fillData(t, raw18) });
      const r = await waitForReceipt(h2, 180_000);
      setMsg(r.ok ? `Filled in block ${r.blockNumber.toLocaleString("en-US")}.` : "The fill reverted.");
    } catch (e) {
      setMsg(explain(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="ed" aria-label="Fill a slice" data-testid="ticket-panel">
      <div className="bar"><span className="tab" aria-selected="true"><i /><span className="nm">slice ticket</span> order #{t.id}</span></div>
      <div className="grid grid-cols-1 gap-4 p-5 md:p-7">
        <p className="h3 m-0">
          {sell ? "Buy" : "Sell"} up to {rawText(t.slice.amount, base.decimals, 6)} {base.symbol} <em>at {priceToHuman(BigInt(t.slice.price), quote.decimals, 4)} {quote.symbol}</em>
        </p>
        <p className="body m-0 text-[15px]">
          You hold one slice of order #{t.id}. The order&apos;s total size, limit and other slices are not in this ticket. Your fill makes this slice&apos;s side, amount
          and price public; the rest stays sealed. Leaf {leafOf(sliceOf({ ...t.slice, position: 0 })).slice(0, 18)}…, proof of {t.proof.length} hashes.
          {t.slice.taker !== "0x0000000000000000000000000000000000000000" ? ` Only ${shortAddress(t.slice.taker)} may fill it.` : ""}
        </p>
        {!deskLive() ? (
          <p className="note warn">The desk is not deployed yet, so this ticket cannot be filled.</p>
        ) : (
          <>
            <label className="fld max-w-[320px]"><span>// amount of {base.symbol}</span><input className="inp" value={amount} onChange={(e) => setAmount(e.target.value)} data-testid="fill-amount" /></label>
            {bits ? (
              <p className={`cm ${bits.reasons === 0n ? "flare" : ""}`} data-testid="fill-check">
                // checkFill: {bits.reasons === 0n ? `would go through; quote moved ${rawText(bits.quote, quote.decimals, 6)} ${quote.symbol}` : reasonsOf(bits.reasons).map((x) => x.text).join("; ")}
              </p>
            ) : null}
            <button type="button" className="btn w-fit" disabled={busy || blocked} onClick={fill} data-testid="fill">
              {!wallet.address ? "Connect to fill" : busy ? "Working…" : `Approve and fill`}
            </button>
          </>
        )}
        {msg ? <p className="note" role="status" data-testid="fill-msg">{msg}</p> : null}
      </div>
    </section>
  );
}
