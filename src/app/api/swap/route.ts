import { allowPublic, tooMany } from "@/lib/guard";
import { getStore } from "@/lib/server/store";
import { decodeTx, isTxHash } from "@/lib/server/swaps";
import { bad, fail, ok } from "@/lib/server/respond";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/* GET /api/swap?hash=0x…: one Robinhood Chain transaction decoded (calldata fields, pool swap events, the sender's token flows). */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "swap", 40, 1200))) return tooMany();
  const hash = new URL(request.url).searchParams.get("hash") ?? "";
  if (!isTxHash(hash)) return bad("Give a transaction hash: 0x and 64 hex characters.");
  try {
    const v = await decodeTx(hash.toLowerCase());
    if (!v) return Response.json({ error: "No mined transaction with that hash on Robinhood Chain." }, { status: 404, headers: { "cache-control": "no-store" } });
    return ok(v, 300);
  } catch (e) {
    return fail(e);
  }
}
