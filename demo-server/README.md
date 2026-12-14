# Demo x402 API
`GET /api/price` charges 0.01 testnet USDC. No payment header -> HTTP 402
with `payment-required` challenge. With payment header -> settles via the
Built on Stellar facilitator when `OZ_API_KEY` is set, otherwise demo mode
labels settlement simulated. Run locally: `node demo-server/server.mjs`,
or deploy `wallet/` to Vercel (API included as a function).
