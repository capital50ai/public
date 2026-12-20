import { isLive } from "@/lib/backend";
import { authMessage, TOO_MANY_CODES } from "@/lib/auth-errors";
import { clientIp, fail, readJson } from "@/lib/request";
import { withinLimit } from "@/lib/security";
import { createClient } from "@/lib/supabase/server";
import { normalizeEmail, normalizePkPhone } from "@/lib/validate";

export async function POST(req: Request) {
  if (!isLive()) return Response.json({ preview: true });
  const body = await readJson(req);
  const email = normalizeEmail(body.email);
  const phone = email ? null : normalizePkPhone(body.phone);
  if (!email && !phone) return fail("Enter your email address.");
  const target = (email ?? phone)!;
  if (!(await withinLimit(`otp:${email ? "email" : "phone"}:${target}`, 3, 3600)) || !(await withinLimit(`otp:ip:${clientIp(req)}`, 10, 3600)))
    return fail(TOO_MANY_CODES, 429);

  const supabase = await createClient();
  const signup = body.flow !== "reset" && body.flow !== "login";
  const { error } = email
    ? signup
      ? await supabase.auth.resend({ type: "signup", email })
      : await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } })
    : signup
      ? await supabase.auth.resend({ type: "sms", phone: phone! })
      : await supabase.auth.signInWithOtp({ phone: phone!, options: { shouldCreateUser: false } });
  // An unknown address gets the same answer as a known one.
  if (error && error.status === 429) return fail(authMessage(error), 429);
  if (error && signup) return fail(authMessage(error));
  return Response.json({ ok: true });
}
