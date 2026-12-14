/**
 * Client-side mirror of the on-chain agent-policy contract.
 * The contract is the source of truth; this guard lets the agent refuse
 * before signing, with the same typed reasons the contract returns.
 * Amounts are token smallest units (USDC: 7 decimals on Stellar).
 */

export interface Capability {
  owner: string;
  agent: string;
  perPaymentCap: bigint;
  dailyCap: bigint;
  spentToday: bigint;
  /** UTC day index spentToday belongs to */
  day: bigint;
  /** unix seconds */
  expiresAt: bigint;
  revoked: boolean;
  allowlist: string[];
}

export type RefusalReason =
  | "Revoked"
  | "Expired"
  | "OverPerPaymentCap"
  | "OverDailyCap"
  | "RecipientNotAllowed"
  | "InvalidAmount";

export class PolicyRefusal extends Error {
  constructor(public reason: RefusalReason, detail: string) {
    super(`Keygate refused payment: ${reason} — ${detail}`);
    this.name = "PolicyRefusal";
  }
}

const DAY_SECS = 86_400n;

export function checkPayment(
  cap: Capability,
  recipient: string,
  amount: bigint,
  nowSecs: bigint = BigInt(Math.floor(Date.now() / 1000)),
): void {
  if (amount <= 0n) throw new PolicyRefusal("InvalidAmount", "amount must be > 0");
  if (cap.revoked) throw new PolicyRefusal("Revoked", "capability was revoked by owner");
  if (nowSecs >= cap.expiresAt)
    throw new PolicyRefusal("Expired", `expired at ${cap.expiresAt}`);
  if (amount > cap.perPaymentCap)
    throw new PolicyRefusal(
      "OverPerPaymentCap",
      `${amount} > per-payment cap ${cap.perPaymentCap}`,
    );
  if (!cap.allowlist.includes(recipient))
    throw new PolicyRefusal("RecipientNotAllowed", `${recipient} not on allowlist`);
  const spent = cap.day === nowSecs / DAY_SECS ? cap.spentToday : 0n;
  if (spent + amount > cap.dailyCap)
    throw new PolicyRefusal(
      "OverDailyCap",
      `${spent}+${amount} > daily cap ${cap.dailyCap}`,
    );
}

export interface Receipt {
  capabilityId: bigint;
  recipient: string;
  amount: bigint;
  at: string;
  txHash?: string;
  url?: string;
}
