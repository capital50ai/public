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
    expect(nowpaymentsConfig()).toEqual({ apiKey: "key", ipnSecret: "secret", rate: 280.5 });
    expect(cryptoSetupProblems()).toEqual([]);
  });
  it("explains a bad rate or mode", () => {
    Object.assign(process.env, { NOWPAYMENTS_API_KEY: "k", NOWPAYMENTS_IPN_SECRET: "s", USDT_PKR_RATE: "Rs 280", PAYMENTS_MODE: "production" });
    expect(cryptoSetupProblems()).toEqual(["USDT_PKR_RATE is not a number (use e.g. 280)", 'PAYMENTS_MODE is "production", should be live']);
  });
});
