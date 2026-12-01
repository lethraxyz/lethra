import { Suspense } from "react";
import { PageHead } from "@/components/site/PageHead";
import { DeskNotice } from "@/components/desk/DeskNotice";
import { SpotApp } from "@/components/desk/SpotApp";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/spot",
  title: "Spot: sealed orders | Lethra",
  description: "Post a resting order on Robinhood Chain as a Merkle root of its slices: size, limit and side stay off the chain until a slice fills. Built and sealed in your browser.",
});

export default function SpotPage() {
  return (
    <>
      <PageHead
        comment="// spot · the sealed desk"
        title="Your size stays sealed."
        tail="Only fills go public."
        aside="LethraSealedDesk · Robinhood Chain"
        lead={
          <>
            Cut an order into slices, seal them in this browser and post only their root with a cover in escrow. A counterparty you give a slice to can fill it
            at its price; the chain then shows that slice and nothing else. Move the slider to see which numbers each fill reveals.
          </>
        }
      >
        <div className="mt-6 max-w-[860px]">
          <DeskNotice what="posting and filling" />
        </div>
      </PageHead>
      <Suspense>
        <SpotApp />
      </Suspense>
    </>
  );
}
