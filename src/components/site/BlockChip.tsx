"use client";

import { useChain } from "@/components/site/useChain";
import { CHAIN } from "@/config/brand";

/** Live head block of Robinhood Chain (from /api/chain), with a sonar dot while it answers. */
export function BlockChip() {
  const { data, error } = useChain();
  const live = Boolean(data?.block) && !error;
  return (
    <a className="bl-chip" href={data?.block ? `${CHAIN.explorer}/block/${data.block}` : CHAIN.explorer} target="_blank" rel="noreferrer" data-testid="block-chip">
      <span className={`dot ${live ? "ping" : "off"}`} style={{ width: 6, height: 6 }} />
      {CHAIN.name} block{" "}
      <span className="flash text-[var(--ink)]" key={data?.block ?? 0}>
        {data?.block ? data.block.toLocaleString("en-US") : "…"}
      </span>
    </a>
  );
}
