"use client";

import { useEffect, useState } from "react";
import { loadOrders } from "@/lib/desk/store";
import type { SealedOrder } from "@/lib/desk/order";

/** The sealed orders held in this browser, kept in sync across components and tabs. */
export function useOrders() {
  const [list, setList] = useState<SealedOrder[]>([]);
  useEffect(() => {
    const on = () => setList(loadOrders());
    on();
    window.addEventListener("lethra-orders", on);
    window.addEventListener("storage", on);
    return () => {
      window.removeEventListener("lethra-orders", on);
      window.removeEventListener("storage", on);
    };
  }, []);
  return list;
}
