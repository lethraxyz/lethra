import { allowPublic, tooMany } from "@/lib/guard";
import { getStore } from "@/lib/server/store";
import { RECENT_BLOCKS, recentSwaps } from "@/lib/server/swaps";
import { fail, ok } from "@/lib/server/respond";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/* GET /api/swaps: the newest swaps sent to a known router, from the Swap events of the last RECENT_BLOCKS blocks. Memoised 45 s. */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "swaps", 30, 900))) return tooMany();
  try {
    const v = await recentSwaps("latest");
    return ok({ ...v, window: RECENT_BLOCKS }, 30);
  } catch (e) {
    return fail(e);
  }
}
