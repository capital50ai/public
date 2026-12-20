import { isLive } from "@/lib/backend";
import { authMessage, TOO_MANY_CODES } from "@/lib/auth-errors";
import { clientIp, fail, readJson } from "@/lib/request";
import { withinLimit } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { normalizeEmail, normalizePkPhone } from "@/lib/validate";

// Password reset: a code goes to the account's email (or, for older phone accounts, by SMS).
export async function POST(req: Request) {
  if (!isLive()) return Response.json({ preview: true });
  const body = await readJson(req);
  const email = normalizeEmail(body.email);
  const phone = email ? null : normalizePkPhone(body.phone);
  if (!email && !phone) return fail("Enter your email address.", 400, "email");
  const target = (email ?? phone)!;
  if (!(await withinLimit(`otp:${email ? "email" : "phone"}:${target}`, 3, 3600)) || !(await withinLimit(`otp:ip:${clientIp(req)}`, 10, 3600)))
    return fail(TOO_MANY_CODES, 429, "email");

  const supabase = await createClient();
  let error;
  if (email) {
    // An account opened with a phone number logs in by phone: send its code there, verified the same way.
    const { data: p } = await createAdminClient().from("profiles").select("phone").ilike("email", email).maybeSingle();
    if (p?.phone) {
      ({ error } = await supabase.auth.signInWithOtp({ phone: p.phone, options: { shouldCreateUser: false } }));
      if (error && error.status === 429) return fail(authMessage(error), 429, "email");
      return Response.json({ ok: true });   // never reveal the number; /api/auth/verify looks it up again
    }
    ({ error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } }));
  } else {
    ({ error } = await supabase.auth.signInWithOtp({ phone: phone!, options: { shouldCreateUser: false } }));
  }
  // Same response whether or not the address has an account, so addresses can't be probed.
  if (error && error.status === 429) return fail(authMessage(error), 429, "email");
  return Response.json({ ok: true });
}
