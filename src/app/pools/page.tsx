import { Suspense } from "react";
import { PageHead } from "@/components/site/PageHead";
import { PoolsApp } from "@/components/pools/PoolsApp";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/pools",
  title: "Pools: what a swap reveals | Lethra",
  description: "Decode any swap on Robinhood Chain pools: direction, full size, your minimum out and recipient are readable by your RPC provider at broadcast and by everyone once it is in a block.",
});

export default function PoolsPage() {
  return (
    <>
      <PageHead
        comment="// pools · AMM swaps on Robinhood Chain"
        title="A swap carries"
        tail="everything in the open."
        aside="decoded from calldata and logs"
        lead={
          <>
            Direction, full size, the minimum you accept (your slippage setting), the recipient and the deadline are in the calldata. Your RPC provider and the
            sequencer read them the moment you broadcast; everyone reads them once the swap is in a block. This page opens on the newest swap it can decode.
          </>
        }
      />
      <Suspense>
        <PoolsApp />
      </Suspense>
    </>
  );
}
