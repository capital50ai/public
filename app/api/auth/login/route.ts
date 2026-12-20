import { isLive } from "@/lib/backend";
import { authMessage, TOO_MANY, TOO_MANY_CODES } from "@/lib/auth-errors";
import { clientIp, fail, readJson } from "@/lib/request";
import { audit, withinLimit } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { normalizeEmail, normalizePkPhone } from "@/lib/validate";
import { deviceTrusted, newDeviceCodeOn } from "@/lib/devices";
import { maskedEmail, maskedPhone } from "@/lib/otp";

// Email + password (the default). Older accounts opened with a phone number can use either.
export async function POST(req: Request) {
  if (!isLive()) return Response.json({ preview: true });
  const body = await readJson(req);
  const ip = clientIp(req);
  const password = typeof body.password === "string" ? body.password : "";
  if (!password) return fail("Enter your password.", 400, "password");

  let phone: string | null = null;
  let email: string | null = null;
  if (body.by === "phone") {
    phone = normalizePkPhone(body.phone);
    if (!phone) return fail("Enter your mobile number, like 300 1234567.", 400, "phone");
  } else {
    email = normalizeEmail(body.email);
    if (!email) return fail("Enter a valid email address.", 400, "email");
  }
  const limitKey = `login:${email ? "email" : "phone"}:${email ?? phone}`;
  if (!(await withinLimit(limitKey, 5, 900)) || !(await withinLimit(`login:ip:${ip}`, 20, 900))) return fail(TOO_MANY, 429);
  if (email) {
    // a phone-first account signs in through its phone number
    const { data } = await createAdminClient().from("profiles").select("phone").ilike("email", email).maybeSingle();
    if (data?.phone) { phone = data.phone; email = null; }
  }

  const supabase = await createClient();
  const { data, error } = phone
    ? await supabase.auth.signInWithPassword({ phone, password })
    : await supabase.auth.signInWithPassword({ email: email!, password });
  if (error) {
    const msg = authMessage(error);
    const status = error.code === "invalid_credentials" ? 401 : 400;
    return fail(body.by !== "phone" && error.code === "invalid_credentials" ? "Wrong email or password." : msg, status, "password");
  }
  // New browser: the password was right, but finish only after a one-time code (see /api/auth/verify).
  if (newDeviceCodeOn() && !(await deviceTrusted(data.user.id))) {
    await supabase.auth.signOut({ scope: "local" });
    const target = (phone ?? email)!;
    if (!(await withinLimit(`otp:${phone ? "phone" : "email"}:${target}`, 3, 3600)) || !(await withinLimit(`otp:ip:${ip}`, 10, 3600)))
      return fail(TOO_MANY_CODES, 429, "password");
    const { error: sErr } = phone
      ? await supabase.auth.signInWithOtp({ phone, options: { shouldCreateUser: false } })
      : await supabase.auth.signInWithOtp({ email: email!, options: { shouldCreateUser: false } });
    if (sErr) return fail(authMessage(sErr), 400, "password");
    await audit({ actorId: data.user.id, action: "auth.login_code_sent", entity: "auth.users", entityId: data.user.id, ip });
    return Response.json(phone
      ? { ok: true, otp: true, to: maskedPhone(phone), phone: phone.slice(3) }
      : { ok: true, otp: true, to: maskedEmail(email!), email });
  }
  await audit({ actorId: data.user.id, action: "auth.login", entity: "auth.users", entityId: data.user.id, ip });
  return Response.json({ ok: true });
}
