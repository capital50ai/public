import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { isLive } from "@/lib/backend";
import { clientIp } from "@/lib/request";
import { createAdminClient } from "@/lib/supabase/admin";
import { classify, deviceOf, isBot, SOURCE_COOKIE } from "@/lib/traffic";

// Page-view beacon from the public pages. No cookie identifies the visitor: they are a daily hash of
// IP + browser. One small first-party cookie remembers where a visitor first came from (30 days), so a
// sign-up can be credited to the platform that brought them.

export async function POST(req: Request) {
  if (!isLive()) return new Response(null, { status: 204 });
  const ua = req.headers.get("user-agent") ?? "";
  if (isBot(ua)) return new Response(null, { status: 204 });
  let b: Record<string, unknown> = {};
  try { b = JSON.parse((await req.text()).slice(0, 4000)); } catch { return new Response(null, { status: 204 }); }
  const str = (k: string) => (typeof b[k] === "string" ? (b[k] as string) : "");
  const path = str("p").startsWith("/") ? str("p").slice(0, 200) : "/";
  const host = new URL(req.url).host;
  const s = classify({
    referrer: str("r"), host, utmSource: str("s"), utmMedium: str("m"), utmCampaign: str("c"),
    gclid: !!b.g, fbclid: !!b.f, ttclid: !!b.t, invite: !!b.i,
  });
  const day = new Date().toISOString().slice(0, 10);
  const salt = process.env.C50_DATA_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
  const visitor = createHash("sha256").update(`${clientIp(req)}|${ua}|${day}|${salt}`).digest("hex").slice(0, 32);

  const { error } = await createAdminClient().rpc("track_view", {
    p_path: path, p_landing: s.landing, p_source: s.source, p_medium: s.medium, p_campaign: s.campaign,
    p_ref: s.referrerHost, p_device: deviceOf(ua), p_country: req.headers.get("x-vercel-ip-country"), p_visitor: visitor,
  });
  if (error && !/track_view/.test(error.message)) console.error("track_view failed", error.message);

  // first touch only: an existing source cookie is never overwritten
  if (s.landing && !(await cookies()).get(SOURCE_COOKIE)) {
    (await cookies()).set(SOURCE_COOKIE, JSON.stringify({ s: s.source, m: s.medium, c: s.campaign }), {
      httpOnly: true, sameSite: "lax", secure: new URL(req.url).protocol === "https:", path: "/", maxAge: 30 * 86400,
    });
  }
  return new Response(null, { status: 204 });
}
