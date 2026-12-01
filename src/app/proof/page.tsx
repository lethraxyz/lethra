import { PageHead } from "@/components/site/PageHead";
import { ProofApp } from "@/components/desk/ProofApp";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/proof",
  title: "Proof: every fill, checkable | Lethra",
  description: "Every fill on the sealed desk with its transaction, how to check one yourself, and browser checks that open your own order's terms against the chain.",
});

export default function ProofPage() {
  return (
    <>
      <PageHead comment="// proof · fills and their receipts" title="Every fill" tail="leaves a receipt." lead="A fill is an ordinary Robinhood Chain transaction. Its event names the slice it used, and the slice's proof folds to the root the owner posted. Check it without asking anyone." />
      <ProofApp />
    </>
  );
}
