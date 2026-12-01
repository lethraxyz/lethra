import { PageHead } from "@/components/site/PageHead";
import { PortfolioApp } from "@/components/desk/PortfolioApp";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/portfolio",
  title: "Portfolio | Lethra",
  description: "Your wallet's orders and fills on the sealed desk, read from Robinhood Chain, next to the sealed orders kept in this browser.",
});

export default function PortfolioPage() {
  return (
    <>
      <PageHead comment="// portfolio · this wallet, this browser" title="What you hold," tail="and what only you know." lead="Balances, orders and fills come from the chain. The slices and terms of your sealed orders exist only in this browser." />
      <PortfolioApp />
    </>
  );
}
