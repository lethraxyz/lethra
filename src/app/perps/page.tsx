import { PageHead } from "@/components/site/PageHead";
import { PerpsApp } from "@/components/perps/PerpsApp";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/perps",
  title: "Perps: what the venue publishes | Lethra",
  description: "Real resting orders and trades from the Robinhood Chain perp venue's public API: account numbers, full and remaining sizes, and positions before each trade.",
});

export default function PerpsPage() {
  return (
    <>
      <PageHead
        comment="// perps · the venue's public data"
        title="On a public book,"
        tail="X of Y is public."
        aside="read live through this site's server"
        lead={
          <>
            Lethra does not trade perps. This page reads the public endpoints of the perp venue on Robinhood Chain and shows, for real orders and trades
            right now, what anyone can learn: the account behind each order, its full size, how much has filled, and the taker&apos;s position before a trade.
          </>
        }
      />
      <PerpsApp />
    </>
  );
}
