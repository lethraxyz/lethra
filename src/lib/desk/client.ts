"use client";

import { decodeEventLog, decodeFunctionResult, encodeFunctionData, type Hex } from "viem";
import { CONTRACTS } from "@/config/contracts";
import { DESK_ABI, ERC20_ABI } from "@/lib/abi";
import { rpcCall, type ReceiptLog } from "@/lib/client";
import type { SealedOrder, Ticket } from "@/lib/desk/order";

/* Browser reads and calldata for LethraSealedDesk. Writes are sent by the visitor's wallet (WalletProvider.sendTransaction). */

export const DESK = () => CONTRACTS.desk as Hex;

export const postData = (o: SealedOrder) =>
  encodeFunctionData({ abi: DESK_ABI, functionName: "post", args: [o.base.address, o.quote.address, BigInt(o.baseCover), BigInt(o.quoteCover), o.root, o.termsHash, BigInt(o.expiry)] });

export const fillData = (t: Ticket, amount: bigint) =>
  encodeFunctionData({ abi: DESK_ABI, functionName: "fill", args: [BigInt(t.id), { side: t.slice.side, amount: BigInt(t.slice.amount), price: BigInt(t.slice.price), taker: t.slice.taker, salt: t.slice.salt }, t.proof, amount] });

export const cancelData = (id: number) => encodeFunctionData({ abi: DESK_ABI, functionName: "cancel", args: [BigInt(id)] });

export const approveData = (spender: Hex, amount: bigint) => encodeFunctionData({ abi: ERC20_ABI, functionName: "approve", args: [spender, amount] });

async function call<T>(to: string, data: Hex, abi: typeof DESK_ABI | typeof ERC20_ABI, fn: string): Promise<T> {
  const raw = await rpcCall<Hex>("eth_call", [{ to, data }, "latest"]);
  return decodeFunctionResult({ abi, functionName: fn, data: raw } as never) as T;
}

export async function checkPost(owner: string, o: SealedOrder): Promise<bigint> {
  const data = encodeFunctionData({ abi: DESK_ABI, functionName: "checkPost", args: [owner as Hex, o.base.address, o.quote.address, BigInt(o.baseCover), BigInt(o.quoteCover), o.root, BigInt(o.expiry)] });
  return call<bigint>(DESK(), data, DESK_ABI, "checkPost");
}

export async function checkFill(t: Ticket, amount: bigint, taker: string): Promise<{ reasons: bigint; quote: bigint }> {
  const data = encodeFunctionData({ abi: DESK_ABI, functionName: "checkFill", args: [BigInt(t.id), { side: t.slice.side, amount: BigInt(t.slice.amount), price: BigInt(t.slice.price), taker: t.slice.taker, salt: t.slice.salt }, t.proof, amount, taker as Hex] });
  const [reasons, quote] = await call<readonly [bigint, bigint]>(DESK(), data, DESK_ABI, "checkFill");
  return { reasons, quote };
}

export async function checkCancel(id: number, caller: string): Promise<bigint> {
  return call<bigint>(DESK(), encodeFunctionData({ abi: DESK_ABI, functionName: "checkCancel", args: [BigInt(id), caller as Hex] }), DESK_ABI, "checkCancel");
}

export type OnchainOrder = { owner: string; expiry: bigint; fills: number; open: boolean; base: string; quote: string; baseUnit: bigint; baseCover: bigint; quoteCover: bigint; root: Hex; termsHash: Hex; postedAt: bigint };

export async function getOrder(id: number): Promise<OnchainOrder> {
  return call<OnchainOrder>(DESK(), encodeFunctionData({ abi: DESK_ABI, functionName: "getOrder", args: [BigInt(id)] }), DESK_ABI, "getOrder");
}

export async function filledOf(id: number, leaf: Hex): Promise<bigint> {
  return call<bigint>(DESK(), encodeFunctionData({ abi: DESK_ABI, functionName: "filledOf", args: [BigInt(id), leaf] }), DESK_ABI, "filledOf");
}

export async function allowanceOf(token: string, owner: string): Promise<bigint> {
  return call<bigint>(token, encodeFunctionData({ abi: ERC20_ABI, functionName: "allowance", args: [owner as Hex, DESK()] }), ERC20_ABI, "allowance");
}

export async function balanceOf(token: string, owner: string): Promise<bigint> {
  return call<bigint>(token, encodeFunctionData({ abi: ERC20_ABI, functionName: "balanceOf", args: [owner as Hex] }), ERC20_ABI, "balanceOf");
}

/** The order id from a post() receipt (its Posted event). */
export function postedId(logs: ReceiptLog[]): number | null {
  for (const l of logs) {
    if (l.address.toLowerCase() !== CONTRACTS.desk.toLowerCase()) continue;
    try {
      const ev = decodeEventLog({ abi: DESK_ABI, data: l.data as Hex, topics: l.topics as [Hex, ...Hex[]] }) as { eventName: string; args: { id?: bigint } };
      if (ev.eventName === "Posted" && ev.args.id !== undefined) return Number(ev.args.id);
    } catch {
      // other event
    }
  }
  return null;
}
