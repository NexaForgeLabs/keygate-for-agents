// Demo x402 paid API: GET /api/price charges 0.01 testnet USDC.
// No payment header -> 402 + payment-required challenge (x402 v2 shape).
// Payment header -> settle via facilitator if OZ_API_KEY is set;
// otherwise demo mode accepts and clearly labels settlement as simulated.
const PAY_TO = process.env.PAY_TO || "GDPHOIYCNEZAETA5EJDE2IWVP74QQ7BPAEDX7655QN5IWRHCJ2KUUGAS";
const USDC_TESTNET = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const AMOUNT = "100000"; // 0.01 USDC, 7 decimals
const FACILITATOR = process.env.FACILITATOR_URL || "https://channels.openzeppelin.com/x402/testnet";

export default async function handler(req, res) {
  const requirements = {
    scheme: "exact", network: "stellar:testnet", amount: AMOUNT,
    asset: USDC_TESTNET, payTo: PAY_TO, maxTimeoutSeconds: 120,
    extra: { name: "USDC", version: "2" },
  };
  const payment = req.headers["payment-signature"] || req.headers["x-payment"];
  if (!payment) {
    res.setHeader("payment-required", Buffer.from(JSON.stringify({
      x402Version: 2, accepts: [requirements],
      resource: { url: "/api/price", description: "XLM price (demo, 0.01 USDC)" },
    })).toString("base64"));
    return res.status(402).json({ error: "payment required", accepts: [requirements] });
  }
  let settlement = { success: true, simulated: true, note: "Set OZ_API_KEY to settle via facilitator" };
  if (process.env.OZ_API_KEY) {
    const payload = JSON.parse(Buffer.from(payment, "base64").toString("utf8"));
    const r = await fetch(`${FACILITATOR}/settle`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${process.env.OZ_API_KEY}` },
      body: JSON.stringify({ x402Version: 2, paymentPayload: payload, paymentRequirements: requirements }),
    });
    settlement = await r.json();
    if (!settlement.success) return res.status(402).json({ error: "settlement failed", settlement });
  }
  res.setHeader("payment-response", Buffer.from(JSON.stringify(settlement)).toString("base64"));
  return res.status(200).json({ symbol: "XLM", priceUsd: 0.42, paid: "0.01 USDC", settlement });
}
