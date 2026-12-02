import { shortAddress } from "@/config/brand";

/**
 * The label shown for a token: its own symbol() when it answers with printable text, otherwise its short address
 * (0x1234…abcd) so a reader can still tell tokens apart and look one up. Never a bare "?".
 */
export function tokenLabel(address: string, symbol: string | null | undefined): string {
  const clean = (symbol ?? "").replace(/[^\x20-\x7e]/g, "").trim().slice(0, 16);
  return clean && clean !== "?" ? clean : shortAddress(address.toLowerCase());
}
