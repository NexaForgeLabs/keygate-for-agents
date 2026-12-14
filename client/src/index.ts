/**
 * Keygate for Agents — guarded x402 fetch.
 *
 * Flow: agent wants to call an x402-protected API -> guard checks the
 * on-chain capability (caps / allowlist / expiry / revocation) ->
 * only then does the x402 client sign settlement. A refusal means the
 * agent never signs; the owner can revoke at any time and the next
 * payment is refused.
 *
 * x402 on Stellar: Built on Stellar facilitator (testnet)
 * https://channels.openzeppelin.com/x402/testnet — exact scheme, SEP-41 USDC.
 * Docs: https://developers.stellar.org/docs/build/agentic-payments/x402
 */
import { checkPayment, PolicyRefusal, type Capability, type Receipt } from "./policy.js";
import { wrapFetchWithPaymentFromConfig } from "@x402/fetch";
import { createEd25519Signer } from "@x402/stellar";
import { ExactStellarScheme } from "@x402/stellar/exact/client";

export { checkPayment, PolicyRefusal };
export type { Capability, Receipt };

export interface GuardedAgentOptions {
  capabilityId: bigint;
  /** Fetch the live capability from the agent-policy contract. */
  loadCapability: (id: bigint) => Promise<Capability>;
  /**
   * Record the spend on-chain (agent-policy `record_spend`).
   * Must throw PolicyRefusal if the contract refuses.
   */
  recordSpend: (id: bigint, recipient: string, amount: bigint) => Promise<string | undefined>;
  receipts?: Receipt[];
  /** injectable clock (tests) */
  nowSecs?: () => bigint;
}

export interface PaymentIntent {
  recipient: string;
  /** token smallest units */
  amount: bigint;
  url: string;
}

/**
 * Authorize one payment against policy. Throws PolicyRefusal with a
 * typed reason; returns a receipt on success. Call this BEFORE handing
 * the request to the x402 signer.
 */
export async function authorizePayment(
  opts: GuardedAgentOptions,
  intent: PaymentIntent,
): Promise<Receipt> {
  const cap = await opts.loadCapability(opts.capabilityId);
  checkPayment(cap, intent.recipient, intent.amount, opts.nowSecs?.());
  const txHash = await opts.recordSpend(opts.capabilityId, intent.recipient, intent.amount);
  const receipt: Receipt = {
    capabilityId: opts.capabilityId,
    recipient: intent.recipient,
    amount: intent.amount,
    at: new Date().toISOString(),
    txHash,
    url: intent.url,
  };
  opts.receipts?.push(receipt);
  return receipt;
}

export interface X402GuardedOptions extends GuardedAgentOptions {
  /** agent secret key (S...), testnet. Never log it. */
  agentSecret: string;
  network?: "stellar:testnet" | "stellar:pubnet";
}

/** Parse recipient+amount from an x402 402 challenge (v2 header or v1 body). */
export function parsePaymentRequired(res: Response, bodyText = ""): { recipient: string; amount: bigint } {
  const header = res.headers.get("payment-required") || res.headers.get("x-payment-required");
  const raw = header ? Buffer.from(header, "base64").toString("utf8") : bodyText;
  const parsed = JSON.parse(raw);
  const req = (parsed.accepts ?? parsed.paymentRequirements ?? [parsed])[0];
  const recipient = req.payTo ?? req.recipient ?? req.destination;
  const amount = BigInt(req.amount ?? req.maxAmountRequired);
  if (!recipient) throw new Error("x402 challenge missing payTo");
  return { recipient, amount };
}

/**
 * Guarded x402 fetch: probe first, run authorizePayment() against the
 * on-chain capability, and only then let @x402/fetch sign settlement.
 * PolicyRefusal => nothing is signed, nothing settles.
 */
export async function guardedFetch(
  opts: X402GuardedOptions,
  url: string,
  init?: RequestInit,
): Promise<Response> {
  const probe = await fetch(url, init);
  if (probe.status !== 402) return probe;
  const intent = parsePaymentRequired(probe, await probe.clone().text().catch(() => ""));
  await authorizePayment(opts, { ...intent, url });
  const signer = createEd25519Signer(opts.agentSecret, opts.network ?? "stellar:testnet");
  const fetchWithPayment = wrapFetchWithPaymentFromConfig(fetch, {
    schemes: [{ network: opts.network ?? "stellar:testnet", client: new ExactStellarScheme(signer) }],
  });
  return fetchWithPayment(url, init);
}
