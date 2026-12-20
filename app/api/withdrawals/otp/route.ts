import { isLive } from "@/lib/backend";
import { sendOwnCode } from "@/lib/otp";
import { fail } from "@/lib/request";
import { createClient } from "@/lib/supabase/server";

// Sends the one-time code that confirms a withdrawal (or password change) to the investor's own email or phone.
export async function POST(req: Request) {
  if (!isLive()) return Response.json({ preview: true });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail("Please log in again.", 401);
  const r = await sendOwnCode(supabase, user, req);
  if ("error" in r) return fail(r.error, r.status);
  return Response.json({ ok: true, to: r.to });
}
