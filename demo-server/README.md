# Demo API server (stub)

One x402-protected endpoint (e.g. `GET /price/XLM`) charging 0.01 testnet
USDC via the Built on Stellar facilitator
(`https://channels.openzeppelin.com/x402/testnet`).

Wiring is the Dec 15 step, alongside the client signer. The demo flow:
grant capability → agent pays (settles, tx hash) → agent tries over-cap
payment (refused) → owner revokes → agent payment refused.
