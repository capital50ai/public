import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { cryptoSetupProblems, nowpaymentsConfig, paymentsMode } from "@/lib/payments/config";

const keys = ["NOWPAYMENTS_API_KEY", "NOWPAYMENTS_IPN_SECRET", "USDT_PKR_RATE", "PAYMENTS_MODE"];
afterEach(() => keys.forEach((k) => delete process.env[k]));

describe("crypto settings", () => {
  it("names every missing setting", () => {
    expect(cryptoSetupProblems()).toEqual([
      "NOWPAYMENTS_API_KEY is missing", "NOWPAYMENTS_IPN_SECRET is missing", "USDT_PKR_RATE is missing", "PAYMENTS_MODE is missing (set it to live)",
    ]);
    expect(nowpaymentsConfig()).toBeNull();
  });
  it("forgives spaces, capitals and a comma decimal", () => {
    Object.assign(process.env, { NOWPAYMENTS_API_KEY: " key ", NOWPAYMENTS_IPN_SECRET: "secret\n", USDT_PKR_RATE: " 280,5 ", PAYMENTS_MODE: " Live " });
    expect(paymentsMode()).toBe("live");
    expect(nowpaymentsConfig()).toEqual({ apiKey: "key", ipnSecret: "secret", rate: 280.5, feePct: 0, feeFixed: 0 });
    expect(cryptoSetupProblems()).toEqual([]);
  });
  it("explains a bad rate or mode", () => {
    Object.assign(process.env, { NOWPAYMENTS_API_KEY: "k", NOWPAYMENTS_IPN_SECRET: "s", USDT_PKR_RATE: "Rs 280", PAYMENTS_MODE: "production" });
    expect(cryptoSetupProblems()).toEqual(["USDT_PKR_RATE is not a number (use e.g. 280)", 'PAYMENTS_MODE is "production", should be live']);
  });
});

describe("covering NOWPayments' fee", async () => {
  const { invoiceUsd } = await import("@/lib/payments/nowpayments");
  it("asks for less so the payer's total is about the fair value", () => {
    // Rs 10,000 at 280 = $35.71; NOWPayments adds 0.5% + $3.50 on top
    const asked = invoiceUsd(35.71, 0.5, 3.5);
    expect(asked).toBe(32.05);
    expect(Math.round((asked * 1.005 + 3.5) * 100) / 100).toBeCloseTo(35.71, 1);
    expect(invoiceUsd(35.71, 0, 0)).toBe(35.71);        // not covering: unchanged
    expect(invoiceUsd(3, 0.5, 3.5)).toBe(1);             // never below $1
  });
  it("reads the fee settings, capped", () => {
    Object.assign(process.env, { NOWPAYMENTS_API_KEY: "k", NOWPAYMENTS_IPN_SECRET: "s", USDT_PKR_RATE: "280", NOWPAYMENTS_FEE_PERCENT: "0,5", NOWPAYMENTS_FEE_FIXED_USD: "99" });
    expect(nowpaymentsConfig()).toMatchObject({ feePct: 0.5, feeFixed: 20 });
    delete process.env.NOWPAYMENTS_FEE_PERCENT; delete process.env.NOWPAYMENTS_FEE_FIXED_USD;
  });
});
