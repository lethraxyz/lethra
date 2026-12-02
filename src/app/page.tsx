import Link from "next/link";
import { BRAND, CHAIN } from "@/config/brand";
import { deskLive } from "@/config/contracts";
import { BlockChip } from "@/components/site/BlockChip";
import { HeroArt } from "@/components/home/HeroArt";
import { Sources } from "@/components/home/Sources";
import { Viewpoints } from "@/components/home/Viewpoints";
import { Notes } from "@/components/home/Notes";
import { Statement } from "@/components/home/Statement";
import { CheckTerminal } from "@/components/home/CheckTerminal";
import { WhenSection } from "@/components/home/WhenSection";
import { FigBook, FigBrowser, FigFolder, FigKey, FigLeaves, FigLens, FigScale, FigTree, FigVessels } from "@/components/home/Figures";
import { JsonLd } from "@/components/JsonLd";
import { appLd, pageMeta, HOME_DESCRIPTION, HOME_TITLE } from "@/lib/seo";

export const metadata = pageMeta({ path: "/", title: HOME_TITLE, description: HOME_DESCRIPTION });

const DESKS = [
  { href: "/spot", Fig: FigTree, fig: "sealed desk", cat: "// spot", t: "Sealed orders", d: "Size and limit stay off the chain until a slice fills.", tag: "contract" },
  { href: "/perps", Fig: FigBook, fig: "open book", cat: "// perps", t: "Venue visibility", d: "What the perp venue's public API says about real orders.", tag: "live" },
  { href: "/pools", Fig: FigVessels, fig: "two pools", cat: "// pools", t: "Swap visibility", d: "Any swap decoded: size and limit, public from broadcast.", tag: "live" },
  { href: "/portfolio", Fig: FigFolder, fig: "folder", cat: "// portfolio", t: "Your orders", d: "On-chain fills next to the terms only your browser holds.", tag: "wallet" },
  { href: "/proof", Fig: FigLens, fig: "lens", cat: "// proof", t: "Receipts", d: "Any fill can be checked against the root its owner posted.", tag: "contract" },
  { href: "/reserves", Fig: FigScale, fig: "balance", cat: "// reserves", t: "Held vs owed", d: "Each figure read from the chain, with the call it came from.", tag: "contract" },
  { href: "/docs#travel", Fig: FigLeaves, fig: "eight leaves", cat: "// fact", t: "Eight leaves, always", d: "Real slices are padded, so the count never shows.", tag: "rule" },
  { href: "/docs#powers", Fig: FigKey, fig: "no master key", cat: "// fact", t: "No admin key", d: "No owner, fee, pause or upgrade. Only you can cancel.", tag: "rule" },
  { href: "/docs#private", Fig: FigBrowser, fig: "this browser", cat: "// fact", t: "Sealed in your browser", d: "Slices and salts never reach Lethra's server.", tag: "rule" },
] as const;

export default function Home() {
  return (
    <>
      <JsonLd data={appLd} />
      <section className="relative overflow-hidden">
        <div className="wrap grid min-h-[calc(100svh-var(--nav))] items-center gap-10 py-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)]">
          <div className="relative z-10">
            <p className="cm m-0 flex flex-wrap items-center gap-3" data-reveal>
              <span className="dot ping" /> reading {CHAIN.name} · desk contract {deskLive() ? "deployed" : "not deployed yet"} <BlockChip />
            </p>
            <h1 className="h1 mt-7" data-reveal style={{ ["--delay" as string]: 80 }}>
              Who sees your order, <em>and when?</em>
            </h1>
            <p className="lead mt-7 max-w-[560px]" data-reveal style={{ ["--delay" as string]: 160 }}>
              {BRAND.tagline} Lethra reads real swaps, a real perp venue and its own sealed order desk on {CHAIN.name}, and shows what you, the party in the
              middle and the public can read before you sign, after broadcast and after each fill.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-4" data-reveal style={{ ["--delay" as string]: 240 }}>
              <Link href="/pools" className="btn" data-testid="hero-cta">Check the newest swap</Link>
              <Link href="/spot" className="lnk">Seal an order →</Link>
            </div>
            <p className="mt-10 flex items-start gap-3" data-reveal style={{ ["--delay" as string]: 300 }}>
              <span className="dot ping mt-2" />
              <span>
                <span className="cm block">// no wallet needed</span>
                <span className="text-[17px]">Pools and Perps read live data on load</span>
              </span>
            </p>
          </div>
          <div className="relative h-[520px] max-lg:h-[380px]" data-reveal style={{ ["--delay" as string]: 200 }}>
            <HeroArt />
            <span className="cm sm absolute -bottom-7 right-0">// fig. a · a sealed order slip</span>
          </div>
        </div>
      </section>

      <section className="wrap pb-8">
        <Sources />
      </section>

      <section className="sec">
        <div className="wrap">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="cm m-0" data-reveal>// viewpoints</p>
              <h2 className="h2 mt-4" data-reveal>
                One swap, <em>three readers.</em>
              </h2>
            </div>
            <span className="cm" data-reveal>// one file per party · the newest decodable swap</span>
          </div>
          <div className="mt-10">
            <Viewpoints />
          </div>
        </div>
      </section>

      <section className="sec pt-0">
        <div className="wrap">
          <div className="grid items-end gap-6 lg:grid-cols-2">
            <div>
              <p className="cm m-0" data-reveal>// desks</p>
              <h2 className="h2 mt-4" data-reveal>
                Six desks. <em>Three facts.</em>
              </h2>
            </div>
            <p className="body m-0 max-w-[460px] lg:justify-self-end" data-reveal>
              The six tabs read real data or run the contract; the three facts are rules the contract enforces. Nothing here is a mock-up.
            </p>
          </div>
          <div className="grid9 mt-10" data-rows>
            {DESKS.map(({ href, Fig, fig, cat, t, d, tag }, i) => (
              <Link key={t} href={href} className="cell" data-ring>
                <div className="fig">
                  <Fig />
                </div>
                <span className="cap">fig. {String(i + 1).padStart(2, "0")} · {fig}</span>
                <span className="meta">
                  <span>{String(i + 1).padStart(2, "0")}</span>
                  <span>{cat}</span>
                </span>
                <h3>
                  {t} <span className="text-[var(--faint)]">→</span>
                </h3>
                <p>{d}</p>
                <span className="mx-5 mt-4"><span className={`tag ${tag === "live" ? "live" : ""}`}>{tag}</span></span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="sec pt-0">
        <div className="wrap">
          <Notes />
        </div>
      </section>

      <section className="sec pt-0">
        <div className="wrap grid items-start gap-12 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)]">
          <div data-reveal>
            <p className="cm m-0">// when</p>
            <h2 className="h2 mt-4">
              Broadcast is the moment. <em>Not the block.</em>
            </h2>
            <p className="body mt-5 max-w-[440px]">
              For the newest real swap: each column is a moment, each square a field. Lit means the public can read it; grey means only the RPC provider and
              the sequencer can; dark means only you.
            </p>
            <Link href="/pools" className="btn mt-8">Decode a swap</Link>
          </div>
          <div data-reveal>
            <WhenSection />
          </div>
        </div>
      </section>

      <section className="sec pt-0">
        <div className="wrap">
          <p className="cm m-0">// about</p>
          <div className="mt-6 max-w-[1100px]">
            <Statement />
          </div>
          <div className="mt-10 flex flex-wrap gap-6">
            <Link href="/docs" className="lnk">How it works →</Link>
            <Link href="/docs#private" className="lnk">What stays private</Link>
            <a href="/api/proof" className="lnk">/api/proof</a>
          </div>
        </div>
      </section>

      <section className="sec pt-0">
        <div className="wrap">
          <CheckTerminal />
        </div>
      </section>
    </>
  );
}
