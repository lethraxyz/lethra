"use client";

import { useMemo, useState } from "react";
import { swapReport } from "@/lib/swap/visibility";
import type { SwapSummary, SwapView } from "@/lib/swap/types";
import { useJson } from "@/lib/useJson";
import { WhenGrid } from "@/components/vis/VisTable";

/* The reference's sprint grid, as a "when" grid for the newest real swap: columns = moments, squares = fields the public can read. */
export function WhenSection() {
  const recent = useJson<{ swaps: SwapSummary[] }>("/api/swaps", 120_000);
  const first = recent.data?.swaps[0]?.hash ?? null;
  const swap = useJson<SwapView>(first ? `/api/swap?hash=${first}` : null, 0);
  const report = useMemo(() => (swap.data ? swapReport(swap.data) : null), [swap.data]);
  const [k, setK] = useState(1);
  const st = report?.stages[k];
  return (
    <div>
      {report ? (
        <>
          <WhenGrid report={report} active={k} />
          <div className="mt-6 grid grid-cols-3 gap-2">
            {report.stages.map((s, i) => (
              <button key={s.key} type="button" onClick={() => setK(i)} className={`border-0 border-t bg-transparent pt-2 text-left text-[14px] ${i === k ? "border-[var(--ink)] text-[var(--ink)]" : "border-[var(--line)] text-[var(--faint)]"}`}>
                0{i + 1} {s.label}
              </button>
            ))}
          </div>
          <p className="body mt-3 text-[15px]">{st?.when}</p>
        </>
      ) : (
        <p className="cm">// {recent.error ?? swap.error ?? "reading the newest swap on Robinhood Chain…"}</p>
      )}
    </div>
  );
}
