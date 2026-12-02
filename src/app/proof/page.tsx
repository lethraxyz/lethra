import { PageHead } from "@/components/site/PageHead";
import { ProofApp } from "@/components/desk/ProofApp";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/proof",
  title: "Proof: fills and how to check them | Lethra",
  description: "The sealed desk's Filled events as the chain records them, with each transaction; how to check a fill yourself; and browser checks that open your own order's terms against the chain.",
});

export default function ProofPage() {
  return (
    <>
      <PageHead comment="// proof · fills and their receipts" title="A fill" tail="leaves a receipt." lead="A fill is an ordinary Robinhood Chain transaction. Its event names the slice it used, and the slice's proof folds to the root the owner posted. Check it without asking anyone." />
      <ProofApp />
    </>
  );
}
