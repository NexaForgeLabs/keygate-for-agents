# Keygate for Agents

**AI agents can now pay for APIs on Stellar (x402). Keygate is the spending
policy that stops them paying the wrong thing.**

Built for **Stellar Hacks: Full Orbit** (Dec 14–29, 2026). New increment on
the [keygate-stellar](https://keygate-stellar.vercel.app) capability model.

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
- `client/` — TypeScript guarded client: policy mirror + `authorizePayment()`,
  x402 signer wiring (`@x402/fetch` + `@x402/stellar`) is the next step.
  8 tests.
- `demo-server/` — x402-protected demo API (stub; facilitator wiring next).

## Run tests

```bash
export PATH="$HOME/.cargo/bin:$PATH"
cargo test --offline            # 9 contract tests
cd client && npm install && npm test   # 8 client tests
cargo build --release --target wasm32-unknown-unknown --offline
```

## x402 on Stellar

Facilitator (testnet): `https://channels.openzeppelin.com/x402/testnet`
(exact scheme, SEP-41 USDC). Packages: `@x402/stellar`, `@x402/fetch`.
Docs: https://developers.stellar.org/docs/build/agentic-payments/x402

## Roadmap (Full Orbit window)

- [x] Dec 14: scaffold, policy contract + tests, client guard + tests
- [ ] Dec 15: deploy policy contract to testnet; wire x402 signer;
      demo API endpoint charging 0.01 testnet USDC
- [ ] Dec 24–28: one-command demo (grant → pay → over-cap refused →
      revoke → refused), README tx hashes, submit by Dec 28
- [ ] Stretch: guarded CCTP top-up under the same capability

## Status

Local scaffold only — not yet pushed or deployed. Contract IDs / tx
hashes will land here after testnet deploy.
