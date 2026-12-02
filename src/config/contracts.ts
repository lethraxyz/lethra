import { isAddress } from "@/config/brand";

/*
 * Lethra's own contract on Robinhood Chain (chain 4663).
 *   desk  LethraSealedDesk (+ internal library LethraSliceMath, inlined): sealed resting orders. An order is posted as a Merkle
 *         root of its slices plus a hash of its terms, with a public cover escrowed; a counterparty fills one slice at a time at
 *         that slice's own price; only the owner can take the cover back. No owner/admin, no fee, no pause, no upgrade.
 * Deployed 2 Dec 2026 by 0xcf8f3763a273781572ee9dd8f12de52ac433687b; verified on Blockscout and matched byte for byte by
 * `npm run verify-deployment -- --desk <desk> --desk-tx <tx>`.
 * Everything that only reads (swap visibility, perp venue visibility) works without it; posting and filling need it.
 */
const DEPLOYED = {
  desk: "0xb7a3e4d25d144cacbe15fb601d6c99632a447d21",
  /** Block of the deployment transaction (log scans start here). */
  block: 127983659,
  /** Creation transaction. */
  tx: "0x638b69390b2589ad499e8beed53ad6f2a95a32ff9934c96304bd1e34675a873d",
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
