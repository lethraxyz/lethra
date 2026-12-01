import { allowPublic, tooMany } from "@/lib/guard";
import { getStore } from "@/lib/server/store";
import { deskView } from "@/lib/server/desk";
import { fail, ok } from "@/lib/server/respond";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/* GET /api/desk: LethraSealedDesk orders, fills, cancels and reserves, from its events and state. "not deployed yet" until it is. */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "desk", 30, 900))) return tooMany();
  try {
    return ok(await deskView("all"), 10);
  } catch (e) {
    return fail(e);
  }
}
