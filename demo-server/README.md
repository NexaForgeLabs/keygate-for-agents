# Demo x402 API
`GET /api/price` charges 0.01 testnet USDC. No payment header -> HTTP 402
with `payment-required` challenge. With payment header -> settles via the
Settles via the OpenZeppelin testnet facilitator (uses `OZ_API_KEY` if
set, otherwise generates a free testnet key at runtime). Run locally: `node demo-server/server.mjs`,
or deploy `wallet/` to Vercel (API included as a function).
