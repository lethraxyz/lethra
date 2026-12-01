"use client";

import { useState } from "react";
import { publicCount, type VisReport } from "@/lib/vis";

/*
 * The visibility table: stage buttons (before you sign → broadcast → in a block → after fills), then one row per field with
 * what each of the three viewpoints can read. A filled square = readable, an empty one = not.
 */
export function VisTable({ report, initial, testid = "vis" }: { report: VisReport; initial?: number; testid?: string }) {
  const [k, setK] = useState(initial ?? report.stages.length - 1);
  const stage = report.stages[Math.min(k, report.stages.length - 1)];
  return (
    <div data-testid={testid}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="stages" role="group" aria-label="Moment">
          {report.stages.map((s, i) => (
            <button key={s.key} type="button" aria-pressed={i === k} onClick={() => setK(i)} data-testid={`${testid}-stage-${s.key}`}>
              <span className="mono mr-1 text-[11px] opacity-60">{String(i + 1).padStart(2, "0")}</span> {s.label}
            </button>
          ))}
        </div>
        <span className="cm sm" data-testid={`${testid}-count`}>
          public can read {publicCount(stage)} of {stage.rows.length} fields
        </span>
      </div>
      <p className="cm mt-3">// {stage.when}</p>
      <div className="fade-in mt-2" key={stage.key}>
        <table className="vt">
          <thead>
            <tr>
              <th scope="col">field</th>
              {report.columns.map((c) => (
                <th key={c} scope="col">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {stage.rows.map((r) => (
              <tr key={r.field}>
                <th scope="row">{r.field}</th>
                {r.cells.map((c, i) => (
                  <td key={i} className={c.shown ? "seen" : "hid"} data-who={report.columns[i]}>
                    {c.text}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="cm sm mt-3">// source: {report.source}</p>
    </div>
  );
}

/** The "when" grid: one column per moment, one square per field; lit = the public can read it at that moment. */
export function WhenGrid({ report, active }: { report: VisReport; active?: number }) {
  const fields = [...new Set(report.stages.flatMap((s) => s.rows.map((r) => r.field)))].slice(0, 9);
  return (
    <div data-pop>
      <div className="wg" style={{ gridTemplateColumns: `repeat(${report.stages.length}, minmax(0, 1fr))` }}>
        {fields.map((f) =>
          report.stages.map((s, si) => {
            const row = s.rows.find((r) => r.field === f);
            const pub = row?.cells[2].shown;
            const mid = row?.cells[1].shown;
            const cls = pub ? (si === active ? "fl" : "on") : mid ? "mid" : row ? "lo" : "";
            return <span key={`${f}-${s.key}`} className={`sq pop ${cls}`} title={`${f} · ${s.label}: ${pub ? "public" : mid ? "middle party only" : "only you"}`} />;
          }),
        )}
      </div>
      <div className="mt-3 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${report.stages.length}, minmax(0, 1fr))` }}>
        {report.stages.map((s, i) => (
          <span key={s.key} className={`cm sm truncate ${i === active ? "text-[var(--flare)]" : ""}`}>
            {s.label.toLowerCase()}
          </span>
        ))}
      </div>
      <p className="cm sm mt-3">
        <span className="mr-3 inline-block h-2.5 w-2.5 rounded-sm bg-[var(--ink)] align-middle" /> public ·{" "}
        <span className="mx-1 inline-block h-2.5 w-2.5 rounded-sm bg-[#5b6050] align-middle" /> middle party only ·{" "}
        <span className="mx-1 inline-block h-2.5 w-2.5 rounded-sm bg-[#2b2e25] align-middle" /> only you
      </p>
    </div>
  );
}
