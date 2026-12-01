import { BRAND, CHAIN, TOKEN, buyUrl } from "@/config/brand";
import { CaBox } from "@/components/site/CaCopy";
import { PageHead } from "@/components/site/PageHead";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/token",
  title: `${BRAND.symbol} | Lethra`,
  description: `${BRAND.symbol} is Lethra's community token on ${CHAIN.name}. Not launched yet; nothing on the site needs it.`,
});

export default function TokenPage() {
  return (
    <>
      <PageHead comment={`// token · ${BRAND.symbol}`} title={`${BRAND.symbol},`} tail="the community token." lead={`${TOKEN.isLive ? "Live" : "Not launched yet"} on ${CHAIN.name} (gas ETH). Every feature of Lethra works without it.`} />
      <div className="wrap grid gap-8 pb-24 lg:grid-cols-2">
        <section className="panel grid content-start gap-4">
          <p className="cm m-0">// the only address</p>
          <CaBox testid="token-ca" />
          <p className="body m-0 text-[15px]">
            {TOKEN.isLive ? "This is the only contract address of the token. Any other address is not it." : "The address is published here at launch. Until then, any address claiming to be it is not it."} We never send a first DM.
          </p>
          {TOKEN.isLive ? (
            <a className="btn w-fit" href={buyUrl()} target="_blank" rel="noreferrer">Open on the launchpad</a>
          ) : (
            <span className="tag w-fit">launchpad TBA</span>
          )}
        </section>
        <section className="panel grid content-start gap-4">
          <p className="cm m-0">// token features</p>
          <div className="flex items-center gap-3"><span className="tag concept">Concept</span><span className="text-[15px]">Visibility report credits</span></div>
          <p className="body m-0 text-[15px]">
            Teams building trading apps that need to compare many order scenarios at once (sizes, slice counts, venues) could spend {BRAND.symbol} as credits for a
            report that runs them together. Not built. The single checks on this site stay free and need no token.
          </p>
          <p className="cm sm m-0">// no price, no yield, no promise. Not financial advice.</p>
        </section>
      </div>
    </>
  );
}
