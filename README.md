> **Moved:** Keygate now lives in the monorepo at https://github.com/NexaForgeLabs/keygate — this repo is archived, full history preserved there.

# Keygate Wallet — an agent wallet with spending rules

**Give your AI agent a wallet it cannot overspend.** You grant a budget on
Stellar — per-payment cap, daily cap, recipient allowlist, expiry — and your
agent pays x402 APIs in USDC only inside those rules. Over-cap, wrong
recipient, expired, or after you revoke: **refused, never signed.**

Built for **Stellar Hacks: Full Orbit** (Dec 14–29, 2026) on the
[keygate-stellar](https://keygate-stellar.vercel.app) capability model.
Wallet UI in [`wallet/`](wallet/) (grant / revoke / pay / refusals /
receipts), demo x402 API at `/api/price` (0.01 testnet USDC).

## How it works

1. **Owner grants** an agent a capability on-chain: per-payment cap, daily
   cap, recipient allowlist, expiry. Owner can **revoke instantly**.
2. **Agent pays** x402-protected APIs in USDC — but only inside policy.
   The client checks the capability and records the spend on-chain
   *before* signing settlement.
3. **Outside policy = refused**, with a typed reason: `OverPerPaymentCap`,
   `OverDailyCap`, `RecipientNotAllowed`, `Expired`, `Revoked`.
   A refused payment is never signed.

## Layout

- `contracts/agent-policy/` — Soroban policy contract (grant / revoke /
  check / record_spend) + 9 tests. WASM ~17 KB.
- `wallet/` — user-facing wallet UI; `api/price.js` — x402 demo API
  (Vercel function, settles via OZ testnet facilitator).
- `client/` — TypeScript guarded client: policy mirror, `authorizePayment()`,
  and `guardedFetch()` wiring `@x402/fetch` + `@x402/stellar` exact scheme
  behind the policy check. 8 tests.
- `demo-server/` — standalone demo x402 API (`node demo-server/server.mjs`).

## Run tests

```bash
export PATH="$HOME/.cargo/bin:$PATH"
cargo test --offline            # 9 contract tests
cd client && npm install && npm test   # 8 client tests
cargo build --release --target wasm32v1-none --offline
```

## x402 on Stellar

Facilitator (testnet): `https://channels.openzeppelin.com/x402/testnet`
(exact scheme, SEP-41 USDC). Packages: `@x402/stellar`, `@x402/fetch`.
Docs: https://developers.stellar.org/docs/build/agentic-payments/x402

## Roadmap (Full Orbit window)

- [x] Dec 14: scaffold, policy contract + tests, client guard + tests;
      pushed to GitHub; policy contract deployed to testnet with a demo
      capability granted and an in-policy spend recorded
- [x] Dec 14: wallet UI, demo x402 API (402 challenge verified locally),
      guardedFetch x402 signer wired behind authorizePayment
- [x] Dec 14: wallet UI live at https://keygate-for-agents.vercel.app;
      `/api/price` returns a real 402 challenge and settles 0.01 testnet
      USDC via the OpenZeppelin facilitator (tx
      `a966692ba84bf1321a72158c1c0556eb3b740389f95b5ffacb854268fad30bab`)
- [ ] Dec 24–28: one-command demo (grant → pay → over-cap refused →
      revoke → refused), README tx hashes, submit by Dec 28
- [ ] Stretch: guarded CCTP top-up under the same capability

## Status

Live on Stellar testnet (deployed Dec 14, 2026). Full record in
[`testnet.json`](testnet.json).

- Repo: https://github.com/TeethakingBuilds/keygate-for-agents
- Agent-policy contract:
  `CC6Y2URWO74LRQPKN7GWFXEBJBR74Q7Z5QVSCP4WMJNKS7VANRAG7D36`
- Demo capability #0: per-payment cap 0.01 USDC, daily cap 0.10 USDC,
  one allowlisted recipient, 30-day expiry
- Tx hashes: upload
  `19118730720b5f13c47a7fe3bdd3ffd3a24f490798e6ce456e25031f67455fe3`,
  create `2e0ea8cfe7b40c2a8a7867743be69c17cfa6ebc144fe671ac70f86112cae2b92`,
  grant `73229c0b8cc9468156c6f91cea85ecfcf3b45bfba15d3a8657af8bda84872461`,
  record_spend
  `0bc7d713033929488fb1bba26d2b47aa544a3eb0cc042906983111f6c8b047cd`
- Verified on-chain: `get_capability(0)` returns the granted policy
  with 0.001 USDC spent; an over-cap `check` is refused with contract
  error #6 (`OverPerPaymentCap`)
