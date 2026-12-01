"use client";

import { storageKey } from "@/config/storage";
import type { SealedOrder } from "@/lib/desk/order";

/*
 * The trader's sealed orders live in this browser only (localStorage). They are the only copy of the slices and salts:
 * export them as JSON to keep them elsewhere. Nothing here is sent to any server.
 */

const KEY = storageKey("orders");

export function loadOrders(): SealedOrder[] {
  try {
    const raw = localStorage.getItem(KEY);
    const v = raw ? (JSON.parse(raw) as SealedOrder[]) : [];
    return Array.isArray(v) ? v.filter((o) => o && o.v === 1 && typeof o.root === "string") : [];
  } catch {
    return [];
  }
}

export function saveOrders(list: SealedOrder[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 50)));
    window.dispatchEvent(new Event("lethra-orders"));
  } catch {
    // storage full or blocked: the order stays on screen; export it.
  }
}

export function upsertOrder(o: SealedOrder) {
  const list = loadOrders().filter((x) => x.root !== o.root);
  saveOrders([o, ...list]);
}

export function removeOrder(root: string) {
  saveOrders(loadOrders().filter((x) => x.root !== root));
}
