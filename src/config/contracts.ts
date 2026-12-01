import { isAddress } from "@/config/brand";

/*
 * Lethra's own contract on Robinhood Chain (chain 4663).
 *   desk  LethraSealedDesk (+ internal library LethraSliceMath, inlined): sealed resting orders. An order is posted as a Merkle
 *         root of its slices plus a hash of its terms, with a public cover escrowed; a counterparty fills one slice at a time at
 *         that slice's own price; only the owner can take the cover back. No owner/admin, no fee, no pause, no upgrade.
 * Not deployed yet: the owner deploys it from the local /deploy page, then pastes the three values below.
 * Everything that only reads (swap visibility, perp venue visibility) works without it; posting and filling need it.
 */
const DEPLOYED = {
  desk: "TBA",
  /** Block of the deployment transaction (log scans start here). */
  block: 0,
  /** Creation transaction. */
  tx: "",
};

/**
 * Local tests only: NEXT_PUBLIC_LETHRA_TEST_CONTRACTS='{"desk":"0x…","block":1}' at build time points a second build at a
 * contract on an anvil chain. Never set it on Vercel.
 */
function testOverride(): typeof DEPLOYED | null {
  const raw = process.env.NEXT_PUBLIC_LETHRA_TEST_CONTRACTS;
  if (!raw) return null;
  try {
    const v = { ...DEPLOYED, ...(JSON.parse(raw) as Partial<typeof DEPLOYED>) };
    return isAddress(v.desk) ? v : null;
  } catch {
    return null;
  }
}

export const CONTRACTS = testOverride() ?? DEPLOYED;
export const deskLive = () => isAddress(CONTRACTS.desk);
export const CONTRACT_NAME = "LethraSealedDesk" as const;
