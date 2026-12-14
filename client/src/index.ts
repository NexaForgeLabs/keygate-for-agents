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

/**
 * TODO (Dec 15): wire @x402/fetch + @x402/stellar signer here.
 * Shape (from Stellar x402 docs): create an x402 client with the
 * Stellar exact scheme + agent keypair, wrap fetch so 402 responses
 * are paid automatically — but route every payment through
 * authorizePayment() first, parsing recipient+amount from the
 * payment-required header, and abort on PolicyRefusal.
 * Kept as a stub so the guard + contract land first and are testable
 * without a funded testnet account.
 */
export async function guardedFetch(
  _opts: GuardedAgentOptions,
  _url: string,
  _init?: RequestInit,
): Promise<Response> {
  throw new Error(
    "guardedFetch: x402 signer wiring is the Dec 15 step — use authorizePayment() + @x402/fetch meanwhile",
  );
}
