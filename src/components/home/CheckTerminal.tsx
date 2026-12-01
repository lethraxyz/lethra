"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/* The reference's "$ start-project" terminal, as a real form: a transaction hash opens its decoded visibility on Pools. */
export function CheckTerminal() {
  const router = useRouter();
  const [tx, setTx] = useState("");
  const [err, setErr] = useState<string | null>(null);
  return (
    <form
      className="term"
      onSubmit={(e) => {
        e.preventDefault();
        if (!/^0x[0-9a-fA-F]{64}$/.test(tx.trim())) return setErr("a transaction hash is 0x + 64 hex characters");
        router.push(`/pools?tx=${tx.trim()}`);
      }}
    >
      <h2 className="h2 m-0 font-sans">
        Your turn. <em>Who saw your last trade?</em>
      </h2>
      <p className="mt-8">
        <span className="text-[var(--faint)]">$</span> check-visibility
      </p>
      <div className="mt-2 grid items-center gap-x-6 gap-y-2 md:grid-cols-[300px_minmax(0,1fr)]">
        <label htmlFor="ct-tx">
          <span className="flare">?</span> a swap&apos;s transaction hash
        </label>
        <input id="ct-tx" value={tx} onChange={(e) => setTx(e.target.value)} placeholder="0x… (Robinhood Chain)" spellCheck={false} data-testid="home-tx" />
        <span>
          <span className="text-[var(--faint)]">?</span> or no hash
        </span>
        <span className="text-[var(--faint)]">
          open <a className="ulink text-[var(--ink)]" href="/pools">the newest swap</a> / <a className="ulink text-[var(--ink)]" href="/spot">seal an order</a>
        </span>
      </div>
      <div className="mt-8 flex flex-wrap items-center gap-4">
        <button className="btn sm font-sans" data-testid="home-tx-go">Show who sees it</button>
        <span className="blink" aria-hidden="true" />
        {err ? <span className="cm text-[var(--bad)]">// {err}</span> : null}
      </div>
    </form>
  );
}
