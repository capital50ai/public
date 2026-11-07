import { readFile } from "node:fs/promises";
import path from "node:path";
import { isLive } from "@/lib/backend";
import { clientIp } from "@/lib/request";
import { audit, withinLimit } from "@/lib/security";
import { statementData, statementPdf, type Row } from "@/lib/statement";
import { createClient } from "@/lib/supabase/server";

// PDF statement for one month ("2026-09") or "all", from the signed-in investor's own ledger (RLS).
export async function GET(req: Request, { params }: { params: Promise<{ period: string }> }) {
  if (!isLive()) return new Response("Statements are available once your account is live.", { status: 404 });
  const period = (await params).period.replace(/\.pdf$/, "");
  if (period !== "all" && !/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return new Response("Not found", { status: 404 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.redirect(new URL("/auth.html", req.url), 303);
  if (!(await withinLimit(`statement:${user.id}`, 30, 3600))) return new Response("Too many downloads. Try again in an hour.", { status: 429 });

  const [profile, holdings, ledger, closes] = await Promise.all([
    supabase.from("profiles").select("full_name, phone, referral_code").single(),
    supabase.from("holdings").select("id, strategies(name)").returns<{ id: string; strategies: { name: string } }[]>(),
    supabase.from("ledger_entries").select("holding_id, type, amount, ym, created_at, ref_type, meta").order("created_at").returns<Row[]>(),
    supabase.from("month_closes").select("ym").order("ym", { ascending: false }).limit(1),
  ]);
  if (profile.error || holdings.error || ledger.error || closes.error) {
    console.error("statement load failed", (profile.error ?? holdings.error ?? ledger.error ?? closes.error)?.message);
    return new Response("We couldn't build your statement. Please try again.", { status: 503 });
  }
  const names = new Map(holdings.data.map((h) => [h.id, h.strategies.name]));
  const s = statementData(ledger.data, names, period, closes.data[0]?.ym?.slice(0, 7) ?? null);
  const logo = await readFile(path.join(process.cwd(), "public", "icon-192.png")).catch(() => undefined);
  const p = profile.data;
  const pdf = await statementPdf(s, { name: p.full_name || "Investor", phone: p.phone ? `0${p.phone.slice(3)}` : "", code: p.referral_code }, logo);
  await audit({ actorId: user.id, action: "statement.download", entity: "auth.users", entityId: user.id, after: { period }, ip: clientIp(req) });
  return new Response(Buffer.from(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="capital50-statement-${period}.pdf"`,
      "cache-control": "private, no-store",
    },
  });
}
