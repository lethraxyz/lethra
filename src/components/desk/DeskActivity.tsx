"use client";

import type { DeskView } from "@/lib/desk/types";
import { useJson } from "@/lib/useJson";

/** What the desk has actually done so far, counted from its own events (never a fixed sentence). */
export function DeskActivity() {
  const v = useJson<DeskView>("/api/desk", 60_000);
  const d = v.data && v.data.deployed ? v.data : null;
  if (!d) return null;
  const since = `since its deploy block ${d.deployBlock.toLocaleString("en-US")}`;
  return (
    <span className="mt-1 block text-[14px]" data-testid="desk-activity">
      {d.orderCount === 0
        ? `No order has been posted on it yet: 0 Posted, 0 Filled and 0 Cancelled events ${since}.`
        : `${d.orderCount} order(s) posted, ${d.fills.length} fill(s) and ${d.cancels.length} cancel(s) ${since}, read from its events.`}
    </span>
  );
}
