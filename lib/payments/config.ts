import "server-only";

// Test (sandbox) endpoints unless the owner explicitly sets PAYMENTS_MODE=live.
// Values are read forgivingly (spaces, capitals, "280.5" or "280,5") so a typo in Vercel doesn't silently switch payments off.
const env = (k: string) => (process.env[k] ?? "").trim();
export const paymentsMode = (): "sandbox" | "live" => (env("PAYMENTS_MODE").toLowerCase() === "live" ? "live" : "sandbox");

export const jazzcashConfig = () => {
  const { JAZZCASH_MERCHANT_ID: merchantId, JAZZCASH_PASSWORD: password, JAZZCASH_INTEGRITY_SALT: salt } = process.env;
  return merchantId && password && salt ? { merchantId, password, salt } : null;
};

// Which deposit methods investors may use. Crypto (USDT) only, unless DEPOSIT_METHODS lists others
// (comma-separated: usdt,bank,jazzcash) — e.g. to bring back bank transfer later.
export type DepositMethod = "jazzcash" | "easypaisa" | "bank" | "usdt";
export const depositMethodsAllowed = (): DepositMethod[] => {
  const list = (process.env.DEPOSIT_METHODS ?? "usdt").split(",").map((s) => s.trim().toLowerCase());
  return (["usdt", "bank", "jazzcash", "easypaisa"] as const).filter((m) => list.includes(m));
};

export const nowpaymentsConfig = () => {
  const apiKey = env("NOWPAYMENTS_API_KEY"), ipnSecret = env("NOWPAYMENTS_IPN_SECRET");
  const rate = Number(env("USDT_PKR_RATE").replace(/,/g, "."));
  return apiKey && ipnSecret && rate > 0 ? { apiKey, ipnSecret, rate } : null;
};

// For the staff Overview: which crypto settings are missing or invalid (names only, never values).
export const cryptoSetupProblems = (): string[] => {
  const out: string[] = [];
  if (!env("NOWPAYMENTS_API_KEY")) out.push("NOWPAYMENTS_API_KEY is missing");
  if (!env("NOWPAYMENTS_IPN_SECRET")) out.push("NOWPAYMENTS_IPN_SECRET is missing");
  const rate = Number(env("USDT_PKR_RATE").replace(/,/g, "."));
  if (!(rate > 0)) out.push(env("USDT_PKR_RATE") ? "USDT_PKR_RATE is not a number (use e.g. 280)" : "USDT_PKR_RATE is missing");
  if (paymentsMode() !== "live") out.push(env("PAYMENTS_MODE") ? `PAYMENTS_MODE is "${env("PAYMENTS_MODE").slice(0, 12)}", should be live` : "PAYMENTS_MODE is missing (set it to live)");
  return out;
};
