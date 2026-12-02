"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { decodeAbiParameters, type Hex } from "viem";
import { CHAIN, explorerTx, shortAddress } from "@/config/brand";
import { ROUTERS } from "@/config/dex";
import { rpcBatchLoose } from "@/lib/client";
import { decodeSwap } from "@/lib/swap/decode";
import { tokenLabel } from "@/lib/swap/symbol";
import { swapFacts, swapReport } from "@/lib/swap/visibility";
import { jsonish, type SwapSummary, type SwapView, type TokenMeta } from "@/lib/swap/types";
import { useJson } from "@/lib/useJson";
import { VisTable, WhenGrid } from "@/components/vis/VisTable";

type Recent = { head: number; from: number; swaps: SwapSummary[]; scannedTx: number; window: number; readAt: number };

/*
 * Pools: what a swap on Robinhood Chain pools tells each party. Opens on the newest decodable swap (a real transaction, read
 * the moment the page loads), takes any transaction hash, or decodes calldata you are about to sign without sending anything.
 */
export function PoolsApp() {
  const params = useSearchParams();
  const router = useRouter();
  const recent = useJson<Recent>("/api/swaps", 60_000);
  const [hash, setHash] = useState(params.get("tx") ?? "");
  const [view, setView] = useState<SwapView | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const open = useCallback(
    async (h: string, push = true) => {
      const t = h.trim();
      if (!/^0x[0-9a-fA-F]{64}$/.test(t)) {
        setErr("A transaction hash is 0x and 64 hex characters.");
        return;
      }
      setBusy(true);
      setErr(null);
      try {
        const res = await fetch(`/api/swap?hash=${t}`, { cache: "no-store" });
        const body = (await res.json()) as SwapView & { error?: string };
        if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status}).`);
        setView(body);
        setHash(t);
        if (push) router.replace(`/pools?tx=${t}`, { scroll: false });
      } catch (e) {
        setErr(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    },
    [router],
  );

  // Default visitor path: the given ?tx=, else the newest decodable swap.
  useEffect(() => {
    if (view || busy) return;
    const fromUrl = params.get("tx");
    // Loading data on arrival is the point of this effect (the fetch sets state when it answers).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (fromUrl) open(fromUrl, false);
    else if (recent.data?.swaps[0]) open(recent.data.swaps[0].hash, false);
  }, [params, recent.data, view, busy, open]);

  return (
    <div className="wrap grid grid-cols-1 gap-10 pb-24">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section className="ed min-w-0" aria-label="Decoded swap">
          <div className="bar">
            <span className="tab" aria-selected="true">
              <i />
              <span className="nm">{view ? shortAddress(view.hash, 8, 6) : "swap"}</span> pools.tx
            </span>
            <span className="right">{view ? <a className="ulink" href={explorerTx(view.hash)} target="_blank" rel="noreferrer">explorer ↗</a> : null}</span>
          </div>
          <div className="p-5 md:p-7">
            <form
              className="flex flex-wrap gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                open(hash);
              }}
            >
              <label className="fld min-w-0 flex-1">
                <span>// any Robinhood Chain transaction hash</span>
                <input className="inp" value={hash} onChange={(e) => setHash(e.target.value)} placeholder="0x…" spellCheck={false} data-testid="tx-input" />
              </label>
              <button className="btn sm self-end" disabled={busy} data-testid="tx-decode">
                {busy ? "Reading…" : "Decode"}
              </button>
            </form>
            {err ? <p className="note bad mt-4" data-testid="tx-error">{err}</p> : null}
            {view ? <SwapDetail v={view} /> : !err ? <p className="cm mt-6">// reading the newest swap on {CHAIN.name}…</p> : null}
          </div>
        </section>
        <aside className="ed min-w-0 self-start" aria-label="Latest swaps">
          <div className="bar">
            <span className="tab" aria-selected="true">
              <i />
              <span className="nm">latest</span> playlist
            </span>
            <span className="right">{recent.data ? `${recent.data.swaps.length} found` : "…"}</span>
          </div>
          <ul className="m-0 list-none p-0" data-testid="recent">
            {recent.data?.swaps.map((s, i) => (
              <li key={s.hash}>
                <button
                  type="button"
                  onClick={() => open(s.hash)}
                  className={`grid w-full grid-cols-[28px_minmax(0,1fr)] gap-3 border-0 border-b border-[var(--line)] bg-transparent px-4 py-3 text-left transition-colors hover:bg-[var(--panel)] ${view?.hash === s.hash ? "bg-[var(--panel)]" : ""}`}
                >
                  <span className={`cm sm ${view?.hash === s.hash ? "text-[var(--flare)]" : ""}`}>{String(i + 1).padStart(2, "0")}</span>
                  <span className="min-w-0">
                    <span className="block truncate text-[15px]">{s.symbols.join(" → ")}</span>
                    <span className="cm sm block truncate">
                      {s.router} · {s.fn} · block {s.block.toLocaleString("en-US")}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="cm sm m-0 px-4 py-3">
            {recent.error
              ? `// ${recent.error}`
              : recent.data
                ? `// last ${recent.data.window} blocks (${recent.data.from.toLocaleString("en-US")}–${recent.data.head.toLocaleString("en-US")}), ${recent.data.scannedTx} swap transactions read, only those sent to a known router are listed`
                : "// reading Swap events…"}
          </p>
        </aside>
      </div>
      <CalldataCheck />
    </div>
  );
}

function SwapDetail({ v }: { v: SwapView }) {
  const report = useMemo(() => swapReport(v), [v]);
  const f = useMemo(() => swapFacts(v), [v]);
  const [stage, setStage] = useState(2);
  return (
    <div className="mt-8 grid min-w-0 grid-cols-1 gap-8" data-testid="swap-detail">
      <ol className="lines min-w-0 rounded-[8px] border border-[var(--line)]">
        <li><span className="cm">// result · block {v.block.toLocaleString("en-US")}{v.time ? ` · ${new Date(v.time * 1000).toISOString().slice(0, 19).replace("T", " ")} UTC` : ""} · {v.status}</span></li>
        <li><span className="h3">{f.direction}</span></li>
        <li><span><span className="mono text-[var(--faint)]">#</span> {f.router}, <span className="mono text-[14px]">{f.fn}</span></span></li>
        <li><span className="body">Input {f.amountIn}; limit {f.limit}{f.tolerance ? `; slippage setting ${f.tolerance}` : ""}.</span></li>
        <li>
          <dl className="kv">
            <dt>sender</dt><dd>{v.from}</dd>
            <dt>recipient</dt><dd>{f.recipient}</dd>
            <dt>executed</dt><dd>{f.executed}</dd>
            <dt>price</dt><dd>{f.price ?? "—"}</dd>
            <dt>deadline</dt><dd>{f.deadline}</dd>
            <dt>calldata</dt><dd>{v.inputBytes} bytes, all public</dd>
          </dl>
        </li>
      </ol>
      <div className="grid grid-cols-1 gap-8 xl:grid-cols-[minmax(0,1fr)_260px]">
        <VisTable report={report} initial={2} testid="swap-vis" />
        <div>
          <p className="cm mb-3">// when each field becomes public</p>
          <WhenGrid report={report} active={stage} />
          <div className="mt-3 flex gap-2">
            {report.stages.map((s, i) => (
              <button key={s.key} type="button" className="tag" aria-pressed={i === stage} onClick={() => setStage(i)}>
                {String(i + 1).padStart(2, "0")}
              </button>
            ))}
          </div>
        </div>
      </div>
      {v.swaps.length ? (
        <div className="scroll-x">
          <p className="cm mb-2">// pool events in the receipt (public)</p>
          <table className="tbl">
            <thead>
              <tr><th>log</th><th>venue</th><th>pool / pool id</th><th>amounts (raw)</th></tr>
            </thead>
            <tbody>
              {v.swaps.map((s) => (
                <tr key={s.logIndex}>
                  <td className="num">{s.logIndex}</td>
                  <td>{s.venue}</td>
                  <td className="mono text-[12px]">{shortAddress(s.pool, 10, 6)}</td>
                  <td className="mono text-[12px]">{s.amounts.join(" · ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {v.decoded.notes.length ? <p className="note">{v.decoded.notes.join(" ")}</p> : null}
    </div>
  );
}

/** Calldata you are about to sign: decoded here in the browser; nothing is sent, except plain symbol/decimals reads of the tokens it names. */
function CalldataCheck() {
  const [to, setTo] = useState(Object.keys(ROUTERS)[0]);
  const [value, setValue] = useState("0");
  const [data, setData] = useState("");
  const [view, setView] = useState<SwapView | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const run = async () => {
    setErr(null);
    setView(null);
    const d = data.trim();
    if (!/^0x[0-9a-fA-F]*$/.test(d) || d.length < 10) return setErr("Paste the calldata (0x…) your wallet or app shows.");
    if (!/^0x[0-9a-fA-F]{40}$/.test(to.trim())) return setErr("The target is an address (0x + 40 hex).");
    let wei = 0n;
    try {
      wei = BigInt(Math.round(Number(value || "0") * 1e9)) * 10n ** 9n;
    } catch {
      return setErr("Value is ETH, like 0.05.");
    }
    const decoded = decodeSwap(to.trim(), d as Hex, wei);
    const addrs = [...new Set([...decoded.legs.flatMap((l) => l.path), ...decoded.limits.map((l) => l.token)])].filter((a) => a !== "0x0000000000000000000000000000000000000000").slice(0, 8);
    const tokens: Record<string, TokenMeta> = { "0x0000000000000000000000000000000000000000": { symbol: "ETH", decimals: 18 } };
    try {
      const r = await rpcBatchLoose(addrs.flatMap((a) => [{ method: "eth_call", params: [{ to: a, data: "0x95d89b41" }, "latest"] }, { method: "eth_call", params: [{ to: a, data: "0x313ce567" }, "latest"] }]));
      addrs.forEach((a, i) => {
        let symbol = "";
        try {
          symbol = decodeAbiParameters([{ type: "string" }], r[2 * i] as Hex)[0] as string;
        } catch {
          symbol = "";
        }
        const dd = r[2 * i + 1];
        tokens[a] = { symbol: tokenLabel(a, symbol), decimals: typeof dd === "string" && dd.length > 2 ? Number(BigInt(dd)) : null };
      });
    } catch {
      // symbols stay unknown
    }
    setView({ hash: "0x(not sent)", block: 0, time: null, from: "you", to: to.trim().toLowerCase(), value: wei.toString(), status: "success", gasUsed: null, inputBytes: (d.length - 2) / 2, decoded: jsonish(decoded), swaps: [], flows: [], unwrapped: "0", tokens, readAt: Date.now() });
  };
  const report = useMemo(() => {
    if (!view) return null;
    const r = swapReport(view);
    return { ...r, stages: r.stages.slice(0, 2).map((s) => ({ ...s, rows: s.rows.filter((x) => !["What moved", "Execution price", "Slippage setting (limit vs result)", "Sender"].includes(x.field)) })), source: "Decoded in this browser from the calldata you pasted. Nothing was sent." };
  }, [view]);
  return (
    <section className="term" aria-label="Check calldata before signing">
      <p className="m-0">
        <span className="text-[var(--faint)]">$</span> check-calldata <span className="cm">// decoded in this browser; nothing is sent</span>
      </p>
      <div className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 md:grid-cols-[230px_minmax(0,1fr)]">
        <label htmlFor="cd-to"><span className="flare">?</span> router</label>
        <select id="cd-to" className="inp" value={to} onChange={(e) => setTo(e.target.value)}>
          {Object.entries(ROUTERS).map(([a, r]) => (
            <option key={a} value={a}>{r.name} · {shortAddress(a)}</option>
          ))}
        </select>
        <label htmlFor="cd-v"><span className="text-[var(--faint)]">?</span> ETH sent (optional)</label>
        <input id="cd-v" value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" />
        <label htmlFor="cd-d"><span className="flare">?</span> calldata</label>
        <input id="cd-d" value={data} onChange={(e) => setData(e.target.value)} placeholder="0x3593564c…" spellCheck={false} data-testid="cd-input" />
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <button type="button" className="btn sm" onClick={run} data-testid="cd-run">Show who sees it</button>
        <span className="blink" aria-hidden="true" />
      </div>
      {err ? <p className="note bad mt-4 font-sans text-[14px]">{err}</p> : null}
      {report ? (
        <div className="mt-8 font-sans" data-testid="cd-report">
          <VisTable report={report} initial={1} testid="cd-vis" />
        </div>
      ) : null}
    </section>
  );
}
