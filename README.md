# Lethra

Lethra is for traders on Robinhood Chain who want to know, before they sign, who can read their order and when. A label like "private order" does not say what a fill reveals afterwards. Lethra takes a real order or trade and shows, field by field, what the trader, the party in the middle (a counterparty, the RPC provider and sequencer, or a venue) and the public can read before signing, after broadcast, after inclusion in a block and after each fill. It also runs a sealed order desk where a resting order's size and limit stay off the chain until a slice of it fills.

Who sees your order, and when? A visibility check for traders to explore what a fill reveals.

## Read this before anything else

This repository is the working code behind https://lethra.xyz.

- **Swap visibility runs on live data.** `/pools` opens on the newest swap sent to a known router on Robinhood Chain, decodes its calldata and receipt logs, and lays out the three viewpoints. Any transaction hash works, and calldata you are about to sign can be decoded in the browser without sending anything.
- **The perp venue view reads a public API.** `/perps` reads the Robinhood Chain perp venue's public endpoints (no key) on the server and shows what they publish about real orders and trades: account numbers, full and remaining sizes, positions before a trade. Lethra does not trade perps.
- **The sealed desk is live on Robinhood Chain.** `LethraSealedDesk` ([0xb7a3e4d25d144cacbe15fb601d6c99632a447d21](https://robinhoodchain.blockscout.com/address/0xb7a3e4d25d144cacbe15fb601d6c99632a447d21?tab=contract), deployed 2 Dec 2026, source verified on Blockscout) holds each order's cover in escrow; only the order's owner can take it back, and a fill always pays the owner at the owner's own slice price. `/spot` builds and seals orders in your browser, then posts them from your own wallet; counterparties fill from slice tickets. No order has been posted on it yet (0 events as of 2 Dec 2026); `/proof` and `/api/proof` show the live counts.
- **Planned and not built:** $LETHRA credits for reports that compare many order scenarios at once; automatic matching (today the order's owner hands slice tickets to counterparties).
- **Nothing here claims** that any order is private beyond what is listed on `/docs`, that the contract is free of bugs, or that $LETHRA has any value. Not financial advice.

## Layout

| Path | What it is |
|---|---|
| `src/app/` | Pages (`/`, `/spot`, `/perps`, `/pools`, `/portfolio`, `/proof`, `/reserves`, `/docs`, `/token`) and API routes (`/api/swaps`, `/api/swap`, `/api/perps`, `/api/desk`, `/api/proof`, `/api/health`, `/api/chain`, `/api/rpc`). |
| `src/components/` | Interface components: the visibility table, the desk, the pools decoder, the perp view, the wallet dialog. |
| `src/config/` | `brand.ts` (name, ticker, token address, links), `contracts.ts` (the desk address, block and creation transaction), `dex.ts` (Robinhood Chain addresses the site reads, each with how it was checked). |
| `src/lib/` | `desk/` (slices, Merkle tree, terms hash, orders, tickets, visibility), `swap/` (calldata and log decoding, visibility, real fixtures), `perps/`, `server/` (chain and API readers), the RPC relay and rate limits. |
| `contracts/` | `LethraSealedDesk.sol`, `LethraSliceMath.sol` and the Foundry tests (unit, hostile tokens, fuzz, invariants, fork). |
| `scripts/` | `verify-deployment` and the contract artifact builder. |
| `public/` | Brand images (the project mark, token logo and X header) and wallet logos. |

## Run the tests

Node.js 20 or newer.

```
npm install
npm run typecheck
npm test
```

Contracts use [Foundry](https://book.getfoundry.sh/):

```
cd contracts
bash setup.sh
forge test
```

The fork tests run only against a Robinhood Chain RPC: `forge test --match-contract Fork --fork-url <rpc> --evm-version cancun`.

### What was checked for this snapshot

2 Dec 2026 (UTC), Node.js 25, forge 1.5.1, latest run: typecheck exit 0; `npm test` 54 pass / 0 fail (slice and terms hashes equal the contract's forge vectors, reason bits parsed from the Solidity, the checkPost split into order and wallet refusals, order building and tickets, the Spot preset limit from the WETH/USDG pool reserves with its fallbacks, the swap decoder on 11 real Robinhood Chain swaps, token labels, the relay and rate limits); `forge test` 35 passed (29 unit and fuzz tests including fee-on-transfer, no-return, false-returning and re-entering tokens, 3 invariants, 1 hash-vector test, and 2 fork tests that return early without a fork); `next build` 26 routes; every page measured at 360 to 430 px wide with no sideways scroll. Earlier runs: the 2 fork tests ran for real against Robinhood Chain with the real WETH and USDG contracts (1 Dec), a browser run on an anvil fork of Robinhood Chain (chain id 4663) posted, filled and cancelled an order through the site (1 Dec), and after the deploy on 2 Dec (block 127983659) `npm run verify-deployment` printed MATCH (runtime and creation input equal this build byte for byte) and the source was verified on Blockscout. Not run for this snapshot: the anvil-fork browser run.

## Look at the site

```
npm install
npm run build
npm start
```

Open http://localhost:4950. Pools, Perps, Docs and the order builder on Spot work with no configuration. Without `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` (32 hex characters) the wallet dialog says WalletConnect is not configured. Without `ROBINHOOD_RPC_URL` (an https URL) the public Robinhood Chain RPC is used.

## Contracts

| Contract | Address | Explorer |
|---|---|---|
| LethraSealedDesk | `0xb7a3e4d25d144cacbe15fb601d6c99632a447d21` (block 127983659, tx `0x638b69390b2589ad499e8beed53ad6f2a95a32ff9934c96304bd1e34675a873d`) | [Blockscout, verified](https://robinhoodchain.blockscout.com/address/0xb7a3e4d25d144cacbe15fb601d6c99632a447d21?tab=contract) |

An order is posted as a Merkle root of its slices (padded to 8 leaves) and a hash of its terms, with a cover escrowed in the base and/or quote token. A fill reveals one slice; the contract checks the proof, the named counterparty, the slice's remaining amount, the cover, the expiry and that the order is open, then moves both sides in one transaction. `cancel` returns all remaining cover to the owner at any time. No owner, no admin, no fee, no pause, no upgrade; ERC-20 only; tokens that deliver less than asked are refused.

## Verify a deployment

```
npm run verify-deployment -- --desk <address> --desk-tx <creation transaction>
```

The script compares the bytecode on Robinhood Chain with the build in this repository and prints MATCH or the first difference.

## Add the network to your wallet

| Field | Value |
|---|---|
| Network | Robinhood Chain |
| Chain ID | 4663 |
| Currency | ETH |
| RPC | https://rpc.mainnet.chain.robinhood.com |
| Explorer | https://robinhoodchain.blockscout.com |

The site offers to add it when you connect.

## Data sources and limits

- Robinhood Chain JSON-RPC: transactions, receipts and Swap events (Uniswap V2, V3 and v4 shapes) of the last 600 blocks for the newest-swaps list, memoised for 45 seconds; one decoded transaction is kept for 10 minutes.
- Routers decoded field by field: Uniswap V2 Router, SwapRouter02, two Universal Routers (addresses in `src/config/dex.ts`). For any other target the page says it cannot name the fields and shows what the logs moved.
- The perp venue's public API (`api.rh.lighter.xyz`): market list (5 minutes), resting orders and recent trades (8 seconds). The host is fixed in code.
- The desk's own events and state (`/api/desk`, 12 seconds). Blocks the RPC refused are listed as gaps.
- A number that could not be read is shown as "—".

## Token

$LETHRA is the Lethra token on Robinhood Chain. Contract address: announced on https://lethra.xyz at launch. It has no promised value. Its planned feature, credits for multi-scenario visibility reports, is not built; every check on the site works without it.

## Deploy your own

1. Import the repository into a Next.js host (framework preset Next.js, root `./`).
2. Optional environment variables:

| Variable | What it is for | Format |
|---|---|---|
| `ROBINHOOD_RPC_URL` | Server reads (logs, receipts) | https URL |
| `NEXT_PUBLIC_ROBINHOOD_RPC_URL` | Browser reads override | https URL |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | WalletConnect in the wallet dialog | 32 hex characters |
| `KV_REST_API_URL`, `KV_REST_API_TOKEN` | Shared rate limits | https URL, token string |
| `STORE_KEY_PREFIX` | Key prefix in that store | short text, default `lethra:` |

3. Check `/` (200), `/api/health` (`ok: true`), `/api/swaps` (a list) and `/api/proof` after the deploy.
4. Contract: to use your own desk, send the creation code from `src/lib/contracts/artifacts.json` (no constructor arguments) from your own wallet or with `forge create`, paste the address, block and transaction into `src/config/contracts.ts`, then run `npm run verify-deployment`.

## Contributing

Fork the repository, branch from `main`, and run `npm run typecheck`, `npm test` and `npm run build`, and `bash setup.sh && forge test` in `contracts/` before opening a pull request. For a bug, open an issue with the expected and actual behavior and minimal steps. Keep private keys, seed phrases and environment values out of issues.

## Security

Please do not open a public issue for a suspected vulnerability. Use GitHub private vulnerability reporting: open the **Security** tab of this repository and choose **Report a vulnerability**. If that tab is not available, write to security@lethra.xyz. The contracts, the API routes and transaction building are in scope; wallets, RPC providers, explorers, the perp venue and launchpads are not. There is no bug bounty.

## Notices and license

This project's original code is released under the [MIT License](LICENSE). The self-hosted fonts Hanken Grotesk and Commit Mono are under the SIL Open Font License (texts in `src/fonts/`). Wallet logos in `public/wallets/` belong to their projects and are used only to identify the wallet. The Lethra name, logo and artwork belong to the project and are not licensed for reuse as a brand.
