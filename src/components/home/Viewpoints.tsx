"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { shortAddress } from "@/config/brand";
import { swapFacts, swapReport } from "@/lib/swap/visibility";
import type { SwapSummary, SwapView } from "@/lib/swap/types";
import { useJson } from "@/lib/useJson";

/*
 * The reference's "selected work" editor, used for one real swap: three files, one per viewpoint, each listing what that
 * party can read once the swap is in a block (the RPC file: at broadcast). Auto-advances every 6 s while in view.
 */
const FILES = [
  { key: "trader", nm: "You", ext: "trader.md", col: 0, stage: 0 },
  { key: "rpc", nm: "RPC + sequencer", ext: "rpc.md", col: 1, stage: 1 },
  { key: "public", nm: "Everyone", ext: "public.md", col: 2, stage: 2 },
] as const;

export function Viewpoints() {
  const recent = useJson<{ swaps: SwapSummary[] }>("/api/swaps", 120_000);
  const first = recent.data?.swaps[0]?.hash ?? null;
  const swap = useJson<SwapView>(first ? `/api/swap?hash=${first}` : null, 0);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => document.visibilityState === "visible" && setI((v) => (v + 1) % FILES.length), 6000);
    return () => clearInterval(t);
  }, [paused]);
  const v = swap.data;
  const report = useMemo(() => (v ? swapReport(v) : null), [v]);
  const facts = useMemo(() => (v ? swapFacts(v) : null), [v]);
  const f = FILES[i];
  const rows = report ? report.stages[f.stage].rows.filter((r) => r.cells[f.col].shown) : [];
  return (
    <div className="ed" data-reveal>
      <div className="bar" role="tablist">
        {FILES.map((x, k) => (
          <button key={x.key} type="button" role="tab" className="tab" aria-selected={k === i} onClick={() => setI(k)}>
            <i />
            <span className="nm">{x.nm}</span> {x.ext}
          </button>
        ))}
      </div>
      <div className="grid min-h-[420px] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <ol className="lines fade-in border-[var(--line)] lg:border-r" key={f.key}>
          <li><span className="cm">// {f.key === "trader" ? "before you sign" : f.key === "rpc" ? "the moment you broadcast" : "once it is in a block"}</span></li>
          <li><span className="h3">{facts ? facts.direction : "Reading the newest swap…"}</span></li>
          <li>
            <span className="body">
              {f.key === "trader"
                ? "Your wallet, and the app that built the calldata, hold every field. Nobody else does yet."
                : f.key === "rpc"
                  ? "Your wallet's RPC provider and the chain's sequencer receive the signed transaction, every field included, before it is in a block."
                  : "Calldata and logs are public for good: the limit you set, and how far the result landed from it."}
            </span>
          </li>
          {rows.slice(0, 7).map((r) => (
            <li key={r.field}>
              <span className="grid grid-cols-[150px_minmax(0,1fr)] gap-3 text-[14px] max-sm:grid-cols-1">
                <span className="mono text-[12.5px] text-[var(--faint)]">{r.field.toLowerCase()}</span>
                <span className="overflow-hidden text-ellipsis">{r.cells[f.col].text}</span>
              </span>
            </li>
          ))}
          <li>
            <span>
              <Link href={v ? `/pools?tx=${v.hash}` : "/pools"} className="btn sm ghost mt-2">Open it in Pools</Link>
            </span>
          </li>
        </ol>
        <div className="p-5">
          <p className="cm m-0">// preview</p>
          <div className="mt-3 rounded-[10px] border border-[var(--line)] bg-[var(--panel)] p-5">
            {report ? (
              <div className="grid gap-2">
                {report.stages[f.stage].rows.slice(0, 9).map((r) => (
                  <div key={r.field} className="flex items-center gap-3">
                    <span className={`inline-block h-3 w-3 shrink-0 rounded-[2px] ${r.cells[f.col].shown ? "bg-[var(--ink)]" : "border border-[var(--dim)]"}`} />
                    <span className={`text-[14px] ${r.cells[f.col].shown ? "" : "text-[var(--dim)]"}`}>{r.field}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="cm m-0">// {recent.error ?? swap.error ?? "loading"}</p>
            )}
          </div>
          <button type="button" className="cm sm mt-3 border-0 bg-transparent" onClick={() => setPaused((p) => !p)}>// {paused ? "play" : "pause"}</button>
        </div>
      </div>
      <div className="status">
        <span>main · {v ? shortAddress(v.hash, 10, 6) : "…"}</span>
        <span className="grow" />
        <span>{String(i + 1).padStart(2, "0")} / {String(FILES.length).padStart(2, "0")}</span>
        <span className="prog"><span style={{ width: `${((i + 1) / FILES.length) * 100}%` }} /></span>
        <span>{v ? `block ${v.block.toLocaleString("en-US")}` : ""}</span>
      </div>
    </div>
  );
}
