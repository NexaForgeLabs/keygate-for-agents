import { test } from "node:test";
import assert from "node:assert/strict";
import { checkPayment, PolicyRefusal, authorizePayment } from "../dist/index.js";

const NOW = 1_700_000_000n;
const cap = (over = {}) => ({
  owner: "GOWNER", agent: "GAGENT",
  perPaymentCap: 100n, dailyCap: 250n, spentToday: 0n,
  day: NOW / 86400n, expiresAt: NOW + 7n * 86400n,
  revoked: false, allowlist: ["GMERCHANT"], ...over,
});

test("inside policy passes", () => checkPayment(cap(), "GMERCHANT", 100n, NOW));
test("over per-payment cap refused", () =>
  assert.throws(() => checkPayment(cap(), "GMERCHANT", 101n, NOW),
    (e) => e instanceof PolicyRefusal && e.reason === "OverPerPaymentCap"));
test("over daily cap refused", () =>
  assert.throws(() => checkPayment(cap({ spentToday: 200n }), "GMERCHANT", 51n, NOW),
    (e) => e.reason === "OverDailyCap"));
test("non-allowlisted refused", () =>
  assert.throws(() => checkPayment(cap(), "GSTRANGER", 10n, NOW),
    (e) => e.reason === "RecipientNotAllowed"));
test("revoked refused", () =>
  assert.throws(() => checkPayment(cap({ revoked: true }), "GMERCHANT", 10n, NOW),
    (e) => e.reason === "Revoked"));
test("expired refused", () =>
  assert.throws(() => checkPayment(cap(), "GMERCHANT", 10n, NOW + 7n * 86400n),
    (e) => e.reason === "Expired"));
test("daily resets next day", () =>
  checkPayment(cap({ spentToday: 250n }), "GMERCHANT", 100n, NOW + 86400n));

test("authorizePayment records receipt only when allowed", async () => {
  const receipts = [];
  let recorded = 0;
  const opts = {
    capabilityId: 0n, receipts, nowSecs: () => NOW,
    loadCapability: async () => cap(),
    recordSpend: async () => { recorded++; return "abc123"; },
  };
  const r = await authorizePayment(opts, { recipient: "GMERCHANT", amount: 50n, url: "https://api.example/price" });
  assert.equal(r.txHash, "abc123"); assert.equal(receipts.length, 1);
  await assert.rejects(
    authorizePayment(opts, { recipient: "GMERCHANT", amount: 500n, url: "x" }),
    (e) => e.reason === "OverPerPaymentCap");
  assert.equal(recorded, 1); // refused payment never recorded/signed
});
