import "server-only";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { authMessage, TOO_MANY_CODES } from "@/lib/auth-errors";
import { clientIp } from "@/lib/request";
import { withinLimit } from "@/lib/security";

// One-time codes that confirm a sensitive action (withdrawal, payout method, password change). Accounts
// with a mobile number get them by SMS; accounts opened with email only (the default now) get them by
// email. The code proves the person holds that phone or inbox right now.

const e164 = (phone: string) => `+${phone.replace(/^\+/, "")}`;
export const maskedPhone = (phone: string) => `+92 ${phone.slice(3, 6)} ••••${phone.slice(-3)}`;
export const maskedEmail = (email: string) => {
  const [name, domain] = email.split("@");
  return `${name.slice(0, 2)}${"•".repeat(Math.max(1, Math.min(6, name.length - 2)))}@${domain}`;
};
// Supabase email codes are 6 digits by default (Authentication → Providers → Email → OTP length).
export const codeOk = (c: string) => /^\d{6,8}$/.test(c);

// Sends a code to the signed-in user's own phone or email.
export async function sendOwnCode(supabase: SupabaseClient, user: User, req: Request): Promise<{ error: string; status: number } | { to: string }> {
  const target = user.phone ? e164(user.phone) : user.email;
  if (!target) return { error: "Please log in again.", status: 401 };
  if (!(await withinLimit(`otp:${user.phone ? "phone" : "email"}:${target}`, 3, 3600)) || !(await withinLimit(`otp:ip:${clientIp(req)}`, 10, 3600)))
    return { error: TOO_MANY_CODES, status: 429 };
  const { error } = user.phone
    ? await supabase.auth.signInWithOtp({ phone: target, options: { shouldCreateUser: false } })
    : await supabase.auth.signInWithOtp({ email: target, options: { shouldCreateUser: false } });
  if (error) return { error: authMessage(error), status: error.status === 429 ? 429 : 400 };
  return { to: user.phone ? maskedPhone(target) : maskedEmail(target) };
}

// Checks a code. Returns an error message, or null when it is right.
export async function checkOwnCode(supabase: SupabaseClient, user: User, code: unknown): Promise<string | null> {
  const c = String(code ?? "").replace(/\D/g, "");
  if (!codeOk(c)) return "Enter the code we sent you.";
  if (!(await withinLimit(`otp-check:${user.id}`, 10, 900))) return "Too many wrong codes. Please wait 15 minutes.";
  const { data, error } = user.phone
    ? await supabase.auth.verifyOtp({ phone: e164(user.phone), token: c, type: "sms" })
    : await supabase.auth.verifyOtp({ email: user.email!, token: c, type: "email" });
  if (error || data.user?.id !== user.id) return authMessage(error ?? { code: "otp_expired" });
  return null;
}
