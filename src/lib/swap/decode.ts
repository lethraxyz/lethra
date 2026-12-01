import { decodeAbiParameters, decodeFunctionData, parseAbi, slice as hexSlice, type Hex } from "viem";
import { ROUTERS, type RouterKind } from "@/config/dex";

/*
 * Decodes the calldata of a swap sent to one of the routers listed in src/config/dex.ts: exactly what a signed swap tells
 * anyone who holds it (the RPC provider and sequencer from broadcast, everyone once it is in a block). Pure: no network.
 * Unknown targets and unknown functions are reported as such; nothing is guessed.
 */

export type Leg = {
  venue: "Uniswap V2 pools" | "Uniswap V3 pools" | "v4 pools" | "unknown";
  exact: "in" | "out";
  /** Token path in order, as named in the calldata (V3 path bytes or V2 address list). */
  path: string[];
  fees?: number[];
  amountIn?: bigint;
  amountInMax?: bigint;
  amountOut?: bigint;
  amountOutMin?: bigint;
  /** v4: true when the swap is currency0 -> currency1. */
  zeroForOne?: boolean;
  recipient?: string;
  /** Pays native ETH (value) instead of a token. */
  nativeIn?: boolean;
  nativeOut?: boolean;
};

export type Limit = { kind: "settle-max" | "take-min" | "sweep-min" | "unwrap-min"; token: string; amount: bigint; recipient?: string };

export type DecodedSwap = {
  router: { address: string; name: string; kind: RouterKind } | null;
  selector: string;
  fn: string;
  legs: Leg[];
  limits: Limit[];
  deadline?: bigint;
  /** Native ETH sent with the transaction. */
  value: bigint;
  /** Steps found in the calldata that are not swaps (wrap, permit, sweep...), by name. */
  steps: string[];
  notes: string[];
};

const V2_ABI = parseAbi([
  "function swapExactTokensForTokens(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)",
  "function swapTokensForExactTokens(uint256 amountOut, uint256 amountInMax, address[] path, address to, uint256 deadline)",
  "function swapExactETHForTokens(uint256 amountOutMin, address[] path, address to, uint256 deadline)",
  "function swapTokensForExactETH(uint256 amountOut, uint256 amountInMax, address[] path, address to, uint256 deadline)",
  "function swapExactTokensForETH(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)",
  "function swapETHForExactTokens(uint256 amountOut, address[] path, address to, uint256 deadline)",
  "function swapExactTokensForTokensSupportingFeeOnTransferTokens(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)",
  "function swapExactETHForTokensSupportingFeeOnTransferTokens(uint256 amountOutMin, address[] path, address to, uint256 deadline)",
  "function swapExactTokensForETHSupportingFeeOnTransferTokens(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline)",
]);

const SR02_ABI = parseAbi([
  "struct ExactInputSingleParams { address tokenIn; address tokenOut; uint24 fee; address recipient; uint256 amountIn; uint256 amountOutMinimum; uint160 sqrtPriceLimitX96; }",
  "struct ExactInputParams { bytes path; address recipient; uint256 amountIn; uint256 amountOutMinimum; }",
  "struct ExactOutputSingleParams { address tokenIn; address tokenOut; uint24 fee; address recipient; uint256 amountOut; uint256 amountInMaximum; uint160 sqrtPriceLimitX96; }",
  "struct ExactOutputParams { bytes path; address recipient; uint256 amountOut; uint256 amountInMaximum; }",
  "function exactInputSingle(ExactInputSingleParams params)",
  "function exactInput(ExactInputParams params)",
  "function exactOutputSingle(ExactOutputSingleParams params)",
  "function exactOutput(ExactOutputParams params)",
  "function swapExactTokensForTokens(uint256 amountIn, uint256 amountOutMin, address[] path, address to)",
  "function swapTokensForExactTokens(uint256 amountOut, uint256 amountInMax, address[] path, address to)",
  "function multicall(uint256 deadline, bytes[] data)",
  "function multicall(bytes[] data)",
  "function multicall(bytes32 previousBlockhash, bytes[] data)",
  "function unwrapWETH9(uint256 amountMinimum, address recipient)",
  "function unwrapWETH9(uint256 amountMinimum)",
  "function refundETH()",
  "function sweepToken(address token, uint256 amountMinimum, address recipient)",
  "function sweepToken(address token, uint256 amountMinimum)",
  "function wrapETH(uint256 value)",
]);

const UR_ABI = parseAbi(["function execute(bytes commands, bytes[] inputs, uint256 deadline)", "function execute(bytes commands, bytes[] inputs)"]);

/** Universal Router special recipients. */
export const MSG_SENDER = "0x0000000000000000000000000000000000000001";
export const ADDRESS_THIS = "0x0000000000000000000000000000000000000002";
const NATIVE = "0x0000000000000000000000000000000000000000";

export function recipientWord(r: string | undefined): string | undefined {
  if (!r) return r;
  const l = r.toLowerCase();
  if (l === MSG_SENDER) return "the sender";
  if (l === ADDRESS_THIS) return "the router (passed on later)";
  return l;
}

/** Uniswap V3 path bytes: token(20) fee(3) token(20) ... */
export function decodeV3Path(path: Hex): { tokens: string[]; fees: number[] } {
  const raw = path.slice(2);
  const tokens: string[] = [];
  const fees: number[] = [];
  let i = 0;
  tokens.push(`0x${raw.slice(i, i + 40)}`.toLowerCase());
  i += 40;
  while (i + 46 <= raw.length) {
    fees.push(parseInt(raw.slice(i, i + 6), 16));
    i += 6;
    tokens.push(`0x${raw.slice(i, i + 40)}`.toLowerCase());
    i += 40;
  }
  return { tokens, fees };
}

function decodeV2(data: Hex, value: bigint, out: DecodedSwap) {
  const d = decodeFunctionData({ abi: V2_ABI, data });
  out.fn = d.functionName;
  const a = d.args as readonly unknown[];
  const n = d.functionName;
  const ethIn = n.startsWith("swapExactETH") || n === "swapETHForExactTokens";
  const ethOut = n.endsWith("ForETH") || n === "swapTokensForExactETH" || n.endsWith("ForETHSupportingFeeOnTransferTokens");
  let leg: Leg;
  if (n === "swapExactETHForTokens" || n === "swapExactETHForTokensSupportingFeeOnTransferTokens") {
    leg = { venue: "Uniswap V2 pools", exact: "in", path: (a[1] as string[]).map((x) => x.toLowerCase()), amountIn: value, amountOutMin: a[0] as bigint, recipient: (a[2] as string).toLowerCase() };
    out.deadline = a[3] as bigint;
  } else if (n === "swapETHForExactTokens") {
    leg = { venue: "Uniswap V2 pools", exact: "out", path: (a[1] as string[]).map((x) => x.toLowerCase()), amountOut: a[0] as bigint, amountInMax: value, recipient: (a[2] as string).toLowerCase() };
    out.deadline = a[3] as bigint;
  } else if (n.startsWith("swapExact")) {
    leg = { venue: "Uniswap V2 pools", exact: "in", path: (a[2] as string[]).map((x) => x.toLowerCase()), amountIn: a[0] as bigint, amountOutMin: a[1] as bigint, recipient: (a[3] as string).toLowerCase() };
    out.deadline = a[4] as bigint;
  } else {
    leg = { venue: "Uniswap V2 pools", exact: "out", path: (a[2] as string[]).map((x) => x.toLowerCase()), amountOut: a[0] as bigint, amountInMax: a[1] as bigint, recipient: (a[3] as string).toLowerCase() };
    out.deadline = a[4] as bigint;
  }
  leg.nativeIn = ethIn;
  leg.nativeOut = ethOut;
  out.legs.push(leg);
}

function decodeSr02(data: Hex, value: bigint, out: DecodedSwap, depth = 0) {
  const d = decodeFunctionData({ abi: SR02_ABI, data });
  const a = d.args as readonly unknown[];
  if (depth === 0) out.fn = d.functionName;
  switch (d.functionName) {
    case "multicall": {
      const list = (a.length === 2 ? a[1] : a[0]) as Hex[];
      if (a.length === 2 && typeof a[0] === "bigint") out.deadline = a[0];
      for (const inner of list) {
        try {
          decodeSr02(inner, value, out, depth + 1);
        } catch {
          out.steps.push(`unknown call ${inner.slice(0, 10)}`);
        }
      }
      return;
    }
    case "exactInputSingle": {
      const p = a[0] as { tokenIn: string; tokenOut: string; fee: number; recipient: string; amountIn: bigint; amountOutMinimum: bigint };
      out.legs.push({ venue: "Uniswap V3 pools", exact: "in", path: [p.tokenIn.toLowerCase(), p.tokenOut.toLowerCase()], fees: [Number(p.fee)], amountIn: p.amountIn, amountOutMin: p.amountOutMinimum, recipient: p.recipient.toLowerCase() });
      return;
    }
    case "exactOutputSingle": {
      const p = a[0] as { tokenIn: string; tokenOut: string; fee: number; recipient: string; amountOut: bigint; amountInMaximum: bigint };
      out.legs.push({ venue: "Uniswap V3 pools", exact: "out", path: [p.tokenIn.toLowerCase(), p.tokenOut.toLowerCase()], fees: [Number(p.fee)], amountOut: p.amountOut, amountInMax: p.amountInMaximum, recipient: p.recipient.toLowerCase() });
      return;
    }
    case "exactInput": {
      const p = a[0] as { path: Hex; recipient: string; amountIn: bigint; amountOutMinimum: bigint };
      const { tokens, fees } = decodeV3Path(p.path);
      out.legs.push({ venue: "Uniswap V3 pools", exact: "in", path: tokens, fees, amountIn: p.amountIn, amountOutMin: p.amountOutMinimum, recipient: p.recipient.toLowerCase() });
      return;
    }
    case "exactOutput": {
      const p = a[0] as { path: Hex; recipient: string; amountOut: bigint; amountInMaximum: bigint };
      const { tokens, fees } = decodeV3Path(p.path);
      // Exact-output paths are written output first.
      out.legs.push({ venue: "Uniswap V3 pools", exact: "out", path: [...tokens].reverse(), fees: [...fees].reverse(), amountOut: p.amountOut, amountInMax: p.amountInMaximum, recipient: p.recipient.toLowerCase() });
      return;
    }
    case "swapExactTokensForTokens":
      out.legs.push({ venue: "Uniswap V2 pools", exact: "in", path: (a[2] as string[]).map((x) => x.toLowerCase()), amountIn: a[0] as bigint, amountOutMin: a[1] as bigint, recipient: (a[3] as string).toLowerCase() });
      return;
    case "swapTokensForExactTokens":
      out.legs.push({ venue: "Uniswap V2 pools", exact: "out", path: (a[2] as string[]).map((x) => x.toLowerCase()), amountOut: a[0] as bigint, amountInMax: a[1] as bigint, recipient: (a[3] as string).toLowerCase() });
      return;
    case "unwrapWETH9":
      out.limits.push({ kind: "unwrap-min", token: NATIVE, amount: a[0] as bigint, recipient: (a[1] as string | undefined)?.toLowerCase() });
      out.steps.push("unwrap WETH to ETH");
      return;
    case "sweepToken":
      out.limits.push({ kind: "sweep-min", token: (a[0] as string).toLowerCase(), amount: a[1] as bigint, recipient: (a[2] as string | undefined)?.toLowerCase() });
      out.steps.push("sweep token");
      return;
    default:
      out.steps.push(d.functionName);
  }
}

/** Universal Router command bytes (low 6 bits). */
const UR_CMD: Record<number, string> = {
  0x00: "V3_SWAP_EXACT_IN",
  0x01: "V3_SWAP_EXACT_OUT",
  0x02: "PERMIT2_TRANSFER_FROM",
  0x03: "PERMIT2_PERMIT_BATCH",
  0x04: "SWEEP",
  0x05: "TRANSFER",
  0x06: "PAY_PORTION",
  0x08: "V2_SWAP_EXACT_IN",
  0x09: "V2_SWAP_EXACT_OUT",
  0x0a: "PERMIT2_PERMIT",
  0x0b: "WRAP_ETH",
  0x0c: "UNWRAP_WETH",
  0x0d: "PERMIT2_TRANSFER_FROM_BATCH",
  0x0e: "BALANCE_CHECK_ERC20",
  0x10: "V4_SWAP",
  0x11: "V3_POSITION_MANAGER_PERMIT",
  0x12: "V3_POSITION_MANAGER_CALL",
  0x13: "V4_INITIALIZE_POOL",
  0x14: "V4_POSITION_MANAGER_CALL",
  0x21: "EXECUTE_SUB_PLAN",
};

/** v4 router actions used inside V4_SWAP. */
const V4_ACTION: Record<number, string> = {
  0x06: "SWAP_EXACT_IN_SINGLE",
  0x07: "SWAP_EXACT_IN",
  0x08: "SWAP_EXACT_OUT_SINGLE",
  0x09: "SWAP_EXACT_OUT",
  0x0b: "SETTLE",
  0x0c: "SETTLE_ALL",
  0x0d: "SETTLE_PAIR",
  0x0e: "TAKE",
  0x0f: "TAKE_ALL",
  0x10: "TAKE_PORTION",
  0x11: "TAKE_PAIR",
  0x12: "CLOSE_CURRENCY",
  0x14: "SWEEP",
};

const word = (data: Hex, i: number) => BigInt(hexSlice(data, i * 32, i * 32 + 32));
const addrWord = (data: Hex, i: number) => `0x${hexSlice(data, i * 32, i * 32 + 32).slice(26)}`.toLowerCase();

function decodeV4(input: Hex, out: DecodedSwap) {
  const [actions, params] = decodeAbiParameters([{ type: "bytes" }, { type: "bytes[]" }], input);
  const list = actions.slice(2).match(/../g) ?? [];
  list.forEach((h, k) => {
    const code = parseInt(h, 16);
    const name = V4_ACTION[code] ?? `action 0x${h}`;
    const p = params[k] as Hex | undefined;
    if (!p) return;
    try {
      if (code === 0x06 || code === 0x08) {
        // ExactInputSingleParams / ExactOutputSingleParams: offset, then PoolKey (5 words), zeroForOne, amount, limit, ...
        // (later fields such as hook data are not read, so a build with extra trailing fields decodes the same way).
        const c0 = addrWord(p, 1);
        const c1 = addrWord(p, 2);
        const fee = Number(word(p, 3));
        const zeroForOne = word(p, 6) === 1n;
        const amount = word(p, 7);
        const limit = word(p, 8);
        const path = zeroForOne ? [c0, c1] : [c1, c0];
        out.legs.push(
          code === 0x06
            ? { venue: "v4 pools", exact: "in", path, fees: [fee], amountIn: amount, amountOutMin: limit, zeroForOne }
            : { venue: "v4 pools", exact: "out", path, fees: [fee], amountOut: amount, amountInMax: limit, zeroForOne },
        );
      } else if (code === 0x07 || code === 0x09) {
        // Multi-hop: the currency the swap starts (or ends) with; amounts are read from SETTLE_ALL / TAKE_ALL and the logs.
        out.legs.push({ venue: "v4 pools", exact: code === 0x07 ? "in" : "out", path: [addrWord(p, 1)] });
        out.notes.push("Multi-hop v4 swap: the hops are named in the calldata, the amounts are taken from the settle/take limits and the logs.");
      } else if (code === 0x0c) {
        out.limits.push({ kind: "settle-max", token: addrWord(p, 0), amount: word(p, 1) });
      } else if (code === 0x0f) {
        out.limits.push({ kind: "take-min", token: addrWord(p, 0), amount: word(p, 1) });
      } else {
        out.steps.push(`v4 ${name}`);
      }
    } catch {
      out.steps.push(`v4 ${name} (not decoded)`);
    }
  });
}

function decodeUr(data: Hex, value: bigint, out: DecodedSwap) {
  const d = decodeFunctionData({ abi: UR_ABI, data });
  out.fn = "execute";
  const a = d.args as readonly unknown[];
  const commands = a[0] as Hex;
  const inputs = a[1] as Hex[];
  if (a.length === 3) out.deadline = a[2] as bigint;
  const list = commands.slice(2).match(/../g) ?? [];
  list.forEach((h, k) => {
    const code = parseInt(h, 16) & 0x3f;
    const name = UR_CMD[code] ?? `command 0x${h}`;
    const input = inputs[k];
    try {
      if (code === 0x00 || code === 0x01) {
        const [recipient, amtA, amtB, path] = decodeAbiParameters([{ type: "address" }, { type: "uint256" }, { type: "uint256" }, { type: "bytes" }, { type: "bool" }], input);
        const { tokens, fees } = decodeV3Path(path);
        out.legs.push(
          code === 0x00
            ? { venue: "Uniswap V3 pools", exact: "in", path: tokens, fees, amountIn: amtA, amountOutMin: amtB, recipient: recipient.toLowerCase() }
            : { venue: "Uniswap V3 pools", exact: "out", path: [...tokens].reverse(), fees: [...fees].reverse(), amountOut: amtA, amountInMax: amtB, recipient: recipient.toLowerCase() },
        );
      } else if (code === 0x08 || code === 0x09) {
        const [recipient, amtA, amtB, path] = decodeAbiParameters([{ type: "address" }, { type: "uint256" }, { type: "uint256" }, { type: "address[]" }, { type: "bool" }], input);
        const p = path.map((x) => x.toLowerCase());
        out.legs.push(
          code === 0x08
            ? { venue: "Uniswap V2 pools", exact: "in", path: p, amountIn: amtA, amountOutMin: amtB, recipient: recipient.toLowerCase() }
            : { venue: "Uniswap V2 pools", exact: "out", path: p, amountOut: amtA, amountInMax: amtB, recipient: recipient.toLowerCase() },
        );
      } else if (code === 0x10) {
        decodeV4(input, out);
      } else if (code === 0x0c) {
        const [recipient, min] = decodeAbiParameters([{ type: "address" }, { type: "uint256" }], input);
        out.limits.push({ kind: "unwrap-min", token: NATIVE, amount: min, recipient: recipient.toLowerCase() });
        out.steps.push("UNWRAP_WETH");
      } else if (code === 0x04) {
        const [token, recipient, min] = decodeAbiParameters([{ type: "address" }, { type: "address" }, { type: "uint256" }], input);
        out.limits.push({ kind: "sweep-min", token: token.toLowerCase(), amount: min, recipient: recipient.toLowerCase() });
        out.steps.push("SWEEP");
      } else {
        out.steps.push(name);
      }
    } catch {
      out.steps.push(`${name} (not decoded)`);
    }
  });
  if (value > 0n) out.notes.push("ETH sent with the call pays for the swap (wrapped by the router).");
}

/** Decodes `input` sent to `to` with `value` wei. Never throws: an unknown target or function is described as such. */
export function decodeSwap(to: string | null | undefined, input: Hex, value: bigint): DecodedSwap {
  const target = (to ?? "").toLowerCase();
  const r = ROUTERS[target];
  const out: DecodedSwap = { router: r ? { address: target, name: r.name, kind: r.kind } : null, selector: input.slice(0, 10), fn: "unknown", legs: [], limits: [], value, steps: [], notes: [] };
  if (!r) {
    out.notes.push("The target is not one of the routers this page knows, so its calldata fields cannot be named. The calldata is still public in full; the logs below show what moved.");
    return out;
  }
  try {
    if (r.kind === "v2") decodeV2(input, value, out);
    else if (r.kind === "swaprouter02") decodeSr02(input, value, out);
    else decodeUr(input, value, out);
  } catch {
    out.notes.push(`Function ${out.selector} of ${r.name} is not one this page decodes. The calldata is still public in full.`);
  }
  return out;
}
