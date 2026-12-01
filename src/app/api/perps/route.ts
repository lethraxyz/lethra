import { allowPublic, tooMany } from "@/lib/guard";
import { getStore } from "@/lib/server/store";
import { perpBook, perpMarkets } from "@/lib/server/perps";
import { bad, ok } from "@/lib/server/respond";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

/*
 * GET /api/perps: the perp venue's active markets. GET /api/perps?market=<id>: its public resting orders and recent trades for
 * that market, exactly the fields its public endpoints return. The venue host is fixed in code (src/lib/perps/types.ts).
 */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "perps", 40, 1200))) return tooMany();
  const m = new URL(request.url).searchParams.get("market");
  try {
    if (m === null) return ok({ markets: await perpMarkets("all"), readAt: Date.now() }, 60);
    if (!/^\d{1,6}$/.test(m)) return bad("market must be a market id (an integer).");
    return ok(await perpBook(String(Number(m))), 8);
  } catch (e) {
    const unknown = e instanceof Error && e.message === "unknown market";
    return Response.json({ error: unknown ? "No active market with that id." : "The venue's public API could not be reached." }, { status: unknown ? 404 : 503, headers: { "cache-control": "no-store" } });
  }
}
