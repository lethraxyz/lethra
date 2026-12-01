import { PageHead } from "@/components/site/PageHead";
import { ReservesApp } from "@/components/desk/ReservesApp";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/reserves",
  title: "Reserves: held against owed | Lethra",
  description: "What the sealed desk holds per token against what it owes to open orders, read from Robinhood Chain each time the page opens, every figure with its call.",
});

export default function ReservesPage() {
  return (
    <>
      <PageHead comment="// reserves · held against owed" title="What the desk holds," tail="against what it owes." lead="Every figure is read from the chain when the page opens and names the call it came from, so you can make the same call yourself." />
      <ReservesApp />
    </>
  );
}
