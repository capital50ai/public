import { isLive } from "@/lib/backend";
import { authMessage, TOO_MANY } from "@/lib/auth-errors";
import { clientIp, fail, readJson } from "@/lib/request";
import { audit, withinLimit } from "@/lib/security";
import { createClient } from "@/lib/supabase/server";
import { normalizeEmail, normalizePkPhone } from "@/lib/validate";
import { trustThisDevice } from "@/lib/devices";
import { codeOk } from "@/lib/otp";
import { createAdminClient } from "@/lib/supabase/admin";

// Checks the code from sign-up, password reset or a new-device login. Email accounts (the default)
// get codes by email; older phone accounts by SMS.
export async function POST(req: Request) {
  if (!isLive()) return Response.json({ preview: true });
  const body = await readJson(req);
  let email = normalizeEmail(body.email);
  let phone = email ? null : normalizePkPhone(body.phone);
  // Older accounts opened with a phone number get reset and login codes by SMS, even when they type their email.
  if (email && body.flow !== "signup") {
    const { data: p } = await createAdminClient().from("profiles").select("phone").ilike("email", email).maybeSingle();
    if (p?.phone) { phone = p.phone; email = null; }
  }
  const code = typeof body.code === "string" ? body.code.replace(/\D/g, "") : "";
  if ((!email && !phone) || !codeOk(code)) return fail("Enter the code we sent you.");
  if (!(await withinLimit(`verify:${email ?? phone}`, 10, 900))) return fail(TOO_MANY, 429);

  const supabase = await createClient();
  let { data, error } = email
    ? await supabase.auth.verifyOtp({ email, token: code, type: "email" })
    : await supabase.auth.verifyOtp({ phone: phone!, token: code, type: "sms" });
  // A brand-new email account confirms with the sign-up code type on some Supabase versions.
  if (email && (error || !data.user) && body.flow === "signup") ({ data, error } = await supabase.auth.verifyOtp({ email, token: code, type: "signup" }));
  if (error || !data.user) return fail(authMessage(error ?? { code: "otp_expired" }), 400);

  await audit({
    actorId: data.user.id,
    action: body.flow === "reset" ? "auth.reset_code_verified" : body.flow === "login" ? "auth.login_new_device" : "auth.signup_verified",
    entity: "auth.users",
    entityId: data.user.id,
    ip: clientIp(req),
  });
  // This browser has now proved it holds the inbox or phone.
  await trustThisDevice(data.user.id, req.headers.get("user-agent"));
  return Response.json({ ok: true });
}
