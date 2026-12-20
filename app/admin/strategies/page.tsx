import Link from "next/link";
import { requireStaffPage } from "@/lib/staff";
import { createAdminClient } from "@/lib/supabase/admin";
import { monthLabel, rs, when } from "@/lib/admin";
import { btn, Card, field, Flash, Title } from "../ui";

export const dynamic = "force-dynamic";

type Ret = { ym: string; return_pct: number; status: string; strategy_id: string };
type Daily = { strategy_id: string; day: string; mtd_pct: number; entered_at: string };
const pct = (r: number | null | undefined) => (r == null ? "—" : `${r > 0 ? "+" : ""}${Number(r)}%`);
const dayLabel = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export default async function Strategies({ searchParams }: { searchParams: Promise<{ done?: string; error?: string }> }) {
  const staff = await requireStaffPage();
  const { done, error } = await searchParams;
  const a = createAdminClient();
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Karachi" });
  const month = `${today.slice(0, 7)}-01`;
  const since = new Date(Date.parse(today) - 13 * 864e5).toISOString().slice(0, 10);
  const [{ data: strategies }, { data: rets }, { data: daily }, { data: stats }] = await Promise.all([
    a.from("strategies").select("id, slug, name, kind").eq("active", true).order("sort_order"),
    a.from("strategy_returns").select("ym, return_pct, status, strategy_id").order("ym", { ascending: false }).limit(200).returns<Ret[]>(),
    a.from("strategy_daily").select("strategy_id, day, mtd_pct, entered_at").gte("day", since).order("day", { ascending: false }).returns<Daily[]>(),
    a.rpc("admin_stats", { p_days: 7 }),
  ]);
  const aum = new Map(((stats as { aum?: { slug: string; value: number; investors: number }[] } | null)?.aum ?? []).map((x) => [x.slug, x]));
  const mtd = (id: string) => rets?.find((r) => r.strategy_id === id && r.ym === month && r.status === "mtd")?.return_pct;
  const lastPub = (id: string) => rets?.find((r) => r.strategy_id === id && r.status === "published");
  const days = [...new Set((daily ?? []).map((d) => d.day))];
  const at = (id: string, day: string) => daily?.find((d) => d.strategy_id === id && d.day === day)?.mtd_pct;
  const lastEntry = daily?.[0];
  const canEdit = staff.role === "owner" || staff.role === "compliance";

  return (
    <div className="space-y-6">
      <Title title="Strategies" sub="Update each strategy's month-to-date result every day. Investors see it straight away as this month's estimate; the final monthly figure is published and booked under Returns." />
      <Flash done={done} error={error} />

      <Card>
        <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm">
          <thead className="text-slate-400"><tr><th className="py-1">Strategy</th><th>Invested</th><th>Investors</th><th>Last published month</th><th>{monthLabel(month)} so far</th></tr></thead>
          <tbody>{strategies?.map((s) => {
            const p = lastPub(s.id);
            return (
              <tr key={s.id} className="border-t border-white/5">
                <td className="py-2"><b>{s.name}</b><div className="text-xs text-slate-500">{s.kind}</div></td>
                <td className="tabular-nums">{rs(aum.get(s.slug)?.value ?? 0)}</td>
                <td className="tabular-nums">{aum.get(s.slug)?.investors ?? 0}</td>
                <td className="tabular-nums">{p ? `${pct(p.return_pct)} · ${monthLabel(p.ym)}` : "—"}</td>
                <td className="tabular-nums">{pct(mtd(s.id))}</td>
              </tr>
            );
          })}</tbody>
        </table></div>
        <p className="mt-2 text-xs text-slate-500">{lastEntry ? `Last daily update ${when(lastEntry.entered_at)}.` : "No daily update yet."} Closing a month and publishing its final figure: <Link href="/admin/returns" className="text-[#3FD8E8] hover:underline">Returns</Link>.</p>
      </Card>

      {canEdit && (
        <Card>
          <h2 className="mb-1 font-semibold">Daily P&amp;L update</h2>
          <p className="mb-4 text-sm text-slate-400">Enter each strategy&apos;s result for the month so far (cumulative %, e.g. 6.4 or -1.2). Leave a box empty to keep its figure.</p>
          <form method="post" action="/api/admin/daily-pnl" className="space-y-4">
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-xs text-slate-400">Day<input name="day" type="date" required defaultValue={today} max={today} className={`${field} mt-1 block`} /></label>
              <label className="min-w-64 flex-1 text-xs text-slate-400">Source note (optional)<input name="note" maxLength={200} placeholder="e.g. Broker statement 20 Dec" className={`${field} mt-1 block w-full`} /></label>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {strategies?.map((s) => (
                <label key={s.id} className="rounded-xl bg-white/[.03] p-3 text-sm">
                  <span className="mb-1 block font-medium">{s.name}</span>
                  <span className="flex items-center gap-2">
                    <input name={`mtd_${s.slug}`} type="number" step="0.001" min="-100" max="1000" placeholder={mtd(s.id) != null ? String(mtd(s.id)) : "—"} className={`${field} w-full`} />
                    <span className="text-slate-400">%</span>
                  </span>
                  <span className="mt-1 block text-xs text-slate-500">now {pct(mtd(s.id))}</span>
                </label>
              ))}
            </div>
            <button className={btn}>Save daily update</button>
          </form>
        </Card>
      )}

      <Card>
        <h2 className="mb-3 font-semibold">Last 14 days (month-to-date %)</h2>
        {!days.length ? <p className="text-sm text-slate-400">No daily updates yet.</p> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-slate-400"><tr><th className="py-1">Day</th>{strategies?.map((s) => <th key={s.id}>{s.name.replace(" AI", "")}</th>)}</tr></thead>
            <tbody>{days.map((d) => (
              <tr key={d} className="border-t border-white/5">
                <td className="py-1.5">{dayLabel(d)}</td>
                {strategies?.map((s) => { const v = at(s.id, d); return <td key={s.id} className={`tabular-nums ${v != null && v < 0 ? "text-[#FF6B8B]" : ""}`}>{pct(v)}</td>; })}
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>
    </div>
  );
}
