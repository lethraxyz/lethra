import Link from "next/link";
import { CHAIN, explorerAddress } from "@/config/brand";
import { CONTRACTS, deskLive } from "@/config/contracts";
import { ROUTERS, V4_POOL_MANAGER, USDG, WETH } from "@/config/dex";
import { VENUE_API } from "@/lib/perps/types";
import { PageHead } from "@/components/site/PageHead";
import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  path: "/docs",
  title: "Docs: how it works and what stays private | Lethra",
  description: "How a Lethra sealed order travels, exactly what is private and what is public at each moment, who can do what, where the data comes from, and the contract.",
});

const TOC = [
  ["what", "What Lethra is"],
  ["travel", "How a sealed order travels"],
  ["private", "What stays private"],
  ["public", "What is public"],
  ["amm", "Swaps and the perp venue"],
  ["powers", "Who can do what"],
  ["limits", "Limits"],
  ["contracts", "Contracts and sources"],
  ["coin", "The coin"],
] as const;

export default function DocsPage() {
  return (
    <>
      <PageHead comment="// docs · how it works, in full" title="Exactly what is private," tail="and what is not." lead="Lethra runs on a public chain, so it is worth being exact. Everything below is what the code and the contract do today." />
      <div className="wrap grid grid-cols-1 gap-12 pb-24 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="On this page" className="cm self-start lg:sticky lg:top-24">
          {TOC.map(([id, t], i) => (
            <a key={id} href={`#${id}`} className="block py-1 hover:text-[var(--ink)]">
              {String(i + 1).padStart(2, "0")} {t}
            </a>
          ))}
        </nav>
        <article className="grid max-w-[780px] gap-12 text-[16.5px] leading-[1.7] text-[var(--muted)] [&_h2]:text-[var(--ink)] [&_strong]:text-[var(--ink)]">
          <section id="what">
            <h2 className="h3">What Lethra is</h2>
            <p>
              A visibility check. For a real order or trade on {CHAIN.name} it shows what three parties can read (you, the party in the middle, and the
              public) before you sign, once it is broadcast, once it is in a block, and after each fill. Three sources: swaps on {CHAIN.name} pools, decoded
              from their own calldata and logs (<Link className="ulink" href="/pools">Pools</Link>); the perp venue&apos;s public API (
              <Link className="ulink" href="/perps">Perps</Link>); and Lethra&apos;s own sealed desk, a contract where a resting order&apos;s size and limit stay
              off the chain until a slice fills (<Link className="ulink" href="/spot">Spot</Link>).
            </p>
          </section>
          <section id="travel">
            <h2 className="h3">How a sealed order travels</h2>
            <p><strong>You seal it.</strong> Your browser cuts the order into 1 to 8 slices of uneven size. Each slice is (side, amount, price, counterparty or anyone, a random salt). Each is hashed into a leaf; random padding leaves fill the tree to 8, so the number of real slices does not show. A separate hash commits to (side, total size, limit, root, salt).</p>
            <p><strong>You post the root.</strong> post() sends the two tokens, a cover for each (what you escrow), the root, the terms hash and an expiry. A sell order needs base cover of at least its size; a buy order needs quote cover of at least size times limit. You may add extra cover so the cover does not equal the size, and a decoy in the other token so the side does not show. Both come back in full when you cancel.</p>
            <p><strong>You hand out slices.</strong> A slice ticket is a link holding one slice and its Merkle proof, nothing else. You decide who gets which.</p>
            <p><strong>A counterparty fills.</strong> fill() reveals that slice; the contract checks the proof against your root, the named counterparty if any, that the slice is not over-filled, that the cover holds enough and that the order is open and not expired. Then it moves the tokens: your cover pays the counterparty, the counterparty pays you at the slice&apos;s exact price, in the same transaction.</p>
            <p><strong>You cancel whenever you like.</strong> cancel() closes the order and returns all remaining cover to you, before or after expiry.</p>
          </section>
          <section id="private">
            <h2 className="h3">What stays private</h2>
            <ul className="grid gap-2 pl-5">
              <li>The total size, until every slice has been touched.</li>
              <li>The limit price (only a hash of it is on chain). A touched slice shows its own price.</li>
              <li>The number of slices.</li>
              <li>The side, if you cover both tokens, until the first fill.</li>
              <li>The remaining size: the public sees only the cover still escrowed, which bounds it.</li>
              <li>Untouched slices, forever, unless you share them.</li>
            </ul>
            <p>Your sealed orders live in your browser&apos;s storage. Lethra&apos;s server never receives them. Copy an order&apos;s JSON to keep it elsewhere: without it, nobody (you included) can open the terms.</p>
          </section>
          <section id="public">
            <h2 className="h3">What is public</h2>
            <ul className="grid gap-2 pl-5">
              <li>At post(): your address, the two tokens, both cover amounts, the root, the terms hash and the expiry.</li>
              <li>At each fill: the counterparty&apos;s address, that slice&apos;s side, full amount, price and taker field, the amount filled and the quote moved.</li>
              <li>At cancel: the cover returned.</li>
              <li>A slice ticket is readable by whoever holds it; a ticket for anyone can be filled by anyone who sees it.</li>
            </ul>
            <p>Before a transaction is in a block, your wallet&apos;s RPC provider and the chain&apos;s sequencer hold it in full. {CHAIN.name} has no public pending pool that we could read (txpool_content and pending filters answer &quot;method not available&quot; on the official RPC, checked 1 Dec 2026).</p>
          </section>
          <section id="amm">
            <h2 className="h3">Swaps and the perp venue</h2>
            <p>An AMM swap has no sealed part: the direction, the full input, your minimum out (and so your slippage setting), the recipient and the deadline are in its calldata. Lethra decodes calls to {Object.values(ROUTERS).map((r) => r.name).join(", ")}; for any other target it says it cannot name the fields and shows what the logs moved.</p>
            <p>The perp venue keeps its own order book. Its public endpoints ({VENUE_API}) list each resting order with its account number, full size, remaining size, price and expiry, and each trade with both account numbers and the taker&apos;s and maker&apos;s position size before it. Lethra reads them on its server and shows them as they come; it does not trade there.</p>
          </section>
          <section id="powers">
            <h2 className="h3">Who can do what</h2>
            <ul className="grid gap-2 pl-5">
              <li><strong>The order&apos;s owner</strong> can cancel it and take all remaining cover back at any time. Nothing else.</li>
              <li><strong>A counterparty</strong> holding a slice can fill up to that slice&apos;s amount at its price, if it is named or the slice is open to anyone. It cannot change the price, the amount or the recipient.</li>
              <li><strong>Anyone</strong> can read every order&apos;s public face and every fill.</li>
              <li><strong>Nobody</strong> else: the contract has no owner, admin, fee, pause or upgrade. No function moves a cover except a fill at the owner&apos;s own slice price or the owner&apos;s cancel.</li>
            </ul>
          </section>
          <section id="limits">
            <h2 className="h3">Limits</h2>
            <ul className="grid gap-2 pl-5">
              <li>ERC-20 tokens only; native ETH is not accepted (use WETH). Tokens that take a fee on transfer are refused, measured at every transfer in.</li>
              <li>Orders rest at most 90 days. The owner cannot fill its own order.</li>
              <li>Matching is not automatic: you choose counterparties and give them slices. Lethra runs no matcher.</li>
              <li>This is new code. Start with small amounts.</li>
              <li>Not financial advice. Lethra does not tell you whether to trade.</li>
            </ul>
          </section>
          <section id="contracts">
            <h2 className="h3">Contracts and sources</h2>
            <dl className="kv">
              <dt>desk</dt><dd>{deskLive() ? <a className="ulink" href={`${explorerAddress(CONTRACTS.desk)}?tab=logs`} target="_blank" rel="noreferrer">LethraSealedDesk {CONTRACTS.desk}</a> : "LethraSealedDesk, not deployed yet"}</dd>
              <dt>default pair</dt><dd>{WETH.symbol} {WETH.address} / {USDG.symbol} {USDG.address}</dd>
              <dt>routers</dt><dd>{Object.entries(ROUTERS).map(([a, r]) => `${r.name} ${a}`).join(" · ")}</dd>
              <dt>v4 pools</dt><dd>PoolManager {V4_POOL_MANAGER}</dd>
              <dt>perp venue</dt><dd>{VENUE_API} (public, no key)</dd>
              <dt>machine</dt><dd><a className="ulink" href="/api/proof">/api/proof</a> · <a className="ulink" href="/api/health">/api/health</a> · <a className="ulink" href="/llms.txt">llms.txt</a></dd>
            </dl>
          </section>
          <section id="coin">
            <h2 className="h3">The coin</h2>
            <p>$LETHRA is the project's token, not launched yet. Nothing on this site needs it. Its planned feature, credits for reports that compare the visibility of many order scenarios at once, is a Concept and is not built. See <Link className="ulink" href="/token">the token page</Link>.</p>
          </section>
        </article>
      </div>
    </>
  );
}
