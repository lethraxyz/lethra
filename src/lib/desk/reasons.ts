/* Reason bits of LethraSealedDesk (contracts/src/LethraSealedDesk.sol R_*), in plain words. Order = bit index. */

export const REASONS = [
  { bit: 0, name: "R_NOT_FOUND", text: "No order with that id" },
  { bit: 1, name: "R_CLOSED", text: "The order is closed" },
  { bit: 2, name: "R_EXPIRED", text: "The order has expired" },
  { bit: 3, name: "R_BAD_PROOF", text: "This slice is not part of the order (proof does not match its root)" },
  { bit: 4, name: "R_WRONG_TAKER", text: "This slice names another counterparty" },
  { bit: 5, name: "R_ZERO_AMOUNT", text: "The amount is zero" },
  { bit: 6, name: "R_OVER_SLICE", text: "More than what is left of this slice" },
  { bit: 7, name: "R_OVER_COVER", text: "More than the order's cover still holds" },
  { bit: 8, name: "R_TAKER_FUNDS", text: "The counterparty's wallet holds too little of the token it pays" },
  { bit: 9, name: "R_TAKER_ALLOWANCE", text: "The counterparty has not approved enough of the token it pays" },
  { bit: 10, name: "R_BAD_SIDE", text: "Unknown side" },
  { bit: 11, name: "R_DUST", text: "Too small: the quote amount rounds to zero" },
  { bit: 12, name: "R_TOO_LARGE", text: "Amount or price is above the contract's bounds" },
  { bit: 13, name: "R_SAME_TOKEN", text: "Base and quote are the same token" },
  { bit: 14, name: "R_NOT_TOKEN", text: "A token address has no ERC-20 code (or too many decimals)" },
  { bit: 15, name: "R_ZERO_COVER", text: "No cover: escrow at least one of the two tokens" },
  { bit: 16, name: "R_ZERO_ROOT", text: "Empty slice root" },
  { bit: 17, name: "R_ROOT_USED", text: "This slice root was already posted" },
  { bit: 18, name: "R_BAD_EXPIRY", text: "Expiry must be in the future and at most 90 days away" },
  { bit: 19, name: "R_OWNER_FUNDS", text: "Your wallet holds less than the cover" },
  { bit: 20, name: "R_OWNER_ALLOWANCE", text: "The desk is not approved for the cover yet" },
  { bit: 21, name: "R_NOT_OWNER", text: "Only the order's owner can do this" },
  { bit: 22, name: "R_SELF_FILL", text: "The owner cannot fill its own order" },
] as const;

export function reasonsOf(bits: bigint) {
  return REASONS.filter((r) => (bits >> BigInt(r.bit)) & 1n);
}

export const reasonText = (bits: bigint) => reasonsOf(bits).map((r) => r.text).join("; ");

/** Refusals of checkPost() that depend on the posting wallet (its balance and its approval of the cover). */
export const WALLET_POST_REASONS = new Set(["R_OWNER_FUNDS", "R_OWNER_ALLOWANCE"]);

/**
 * Splits a checkPost() result into what is wrong with the order itself and what is wrong with the wallet. Without a real
 * address (the call used the zero address) the wallet part says nothing and is dropped.
 */
export function splitPostCheck(bits: bigint, forRealAddress: boolean) {
  const all = reasonsOf(bits);
  return {
    order: all.filter((r) => !WALLET_POST_REASONS.has(r.name)),
    wallet: forRealAddress ? all.filter((r) => WALLET_POST_REASONS.has(r.name)) : [],
  };
}
