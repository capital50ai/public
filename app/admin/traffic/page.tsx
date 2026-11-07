import Link from "next/link";
import { requireStaffPage } from "@/lib/staff";
import { createAdminClient } from "@/lib/supabase/admin";
import { rs } from "@/lib/admin";
import { SITE_URL } from "@/lib/seo";
import { btn, Card, field, Stat, Title } from "../ui";

export const dynamic = "force-dynamic";

type Row = { k: string; n: number; s?: string };
type T = {
  days: number; views: number; visitors: number; signups: number; depositors: number; deposited: number;
  sources: { source: string; visitors: number; signups: number; depositors: number; deposited: number }[];
  daily: { d: string; visitors: number; views: number; signups: number }[];
  devices: Row[]; countries: Row[]; pages: Row[]; campaigns: Row[]; referrers: Row[];
};
const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : "—");
const nf = (n: number) => Number(n).toLocaleString("en-US");
const dayLabel = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const COUNTRY: Record<string, string> = { PK: "Pakistan", AE: "UAE", SA: "Saudi Arabia", GB: "United Kingdom", US: "United States", QA: "Qatar", CA: "Canada", OM: "Oman", KW: "Kuwait", DE: "Germany" };

// One series, one hue, bars anchored to the baseline; the hover shows the exact value.
function Bars({ rows, value, label }: { rows: T["daily"]; value: (r: T["daily"][number]) => number; label: string }) {
  const max = Math.max(1, ...rows.map(value));
  return (
    <div>
      <div className="flex h-36 items-end gap-[2px]" role="img" aria-label={`${label} per day`}>
        {rows.map((r) => (
          <div key={r.d} className="group relative flex h-full flex-1 items-end" title={`${dayLabel(r.d)}: ${nf(value(r))} ${label}`}>
            <div className="w-full rounded-t-[4px] bg-[#3FD8E8] group-hover:bg-[#8FEAF3]" style={{ height: `${(value(r) / max) * 100}%`, minHeight: value(r) ? 2 : 0 }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-slate-500">
        <span>{rows[0] && dayLabel(rows[0].d)}</span><span>max {nf(max)}</span><span>{rows.at(-1) && dayLabel(rows.at(-1)!.d)}</span>
      </div>
    </div>
  );
}

function List({ title, rows, fmt = (k) => k }: { title: string; rows: Row[]; fmt?: (k: string) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <Card>
      <h2 className="mb-3 font-semibold">{title}</h2>
      {!rows.length ? <p className="text-sm text-slate-400">No data yet.</p> : (
        <ul className="space-y-2 text-sm">
          {rows.map((r) => (
            <li key={r.k + (r.s ?? "")}>
              <div className="flex justify-between gap-2"><span className="truncate">{fmt(r.k)}{r.s ? <span className="text-slate-500"> · {r.s}</span> : null}</span><span className="tabular-nums text-slate-300">{nf(r.n)}</span></div>
              <div className="mt-1 h-1 rounded bg-white/5"><div className="h-1 rounded bg-[#3FD8E8]/70" style={{ width: `${(r.n / max) * 100}%` }} /></div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default async function Traffic({ searchParams }: { searchParams: Promise<{ days?: string; us?: string; um?: string; uc?: string; page?: string }> }) {
  await requireStaffPage();
  const sp = await searchParams;
  const days = [7, 30, 90].includes(Number(sp.days)) ? Number(sp.days) : 30;
  const { data, error } = await createAdminClient().rpc("admin_traffic", { p_days: days });
  if (error) throw new Error(error.message);
  const t = data as T;

  const tag = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-").slice(0, 40);
  const link = sp.us ? `${SITE_URL}${sp.page === "signup" ? "/auth.html" : "/"}?${new URLSearchParams({
    utm_source: tag(sp.us), ...(sp.um ? { utm_medium: tag(sp.um) } : {}), ...(sp.uc ? { utm_campaign: tag(sp.uc) } : {}) })}${sp.page === "signup" ? "#signup" : ""}` : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Title title="Traffic" sub="Where visitors come from, and how many sign up and deposit. Counted on our own servers; bots are left out." />
        <div className="flex gap-2 text-sm">
          {[7, 30, 90].map((d) => (
            <Link key={d} href={`/admin/traffic?days=${d}`} className={`rounded-xl border px-3 py-1.5 ${d === days ? "border-[#3FD8E8] text-white" : "border-white/15 text-slate-400 hover:text-white"}`}>{d} days</Link>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Visitors" value={nf(t.visitors)} sub={`${nf(t.views)} page views`} />
        <Stat label="Sign-ups" value={nf(t.signups)} sub={`${pct(t.signups, t.visitors)} of visitors`} />
        <Stat label="Made a deposit" value={nf(t.depositors)} sub={`${pct(t.depositors, t.signups)} of sign-ups`} />
        <Stat label="Deposited" value={rs(t.deposited)} sub={`by people who signed up in ${days} days`} />
        <Stat label="Top source" value={t.sources[0]?.source ?? "—"} sub={t.sources[0] ? `${nf(t.sources[0].visitors)} visitors` : "no visits yet"} />
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card><h2 className="mb-3 font-semibold">Visitors per day</h2><Bars rows={t.daily} value={(r) => r.visitors} label="visitors" /></Card>
        <Card><h2 className="mb-3 font-semibold">Sign-ups per day</h2><Bars rows={t.daily} value={(r) => r.signups} label="sign-ups" /></Card>
      </div>

      <Card>
        <h2 className="mb-1 font-semibold">By platform</h2>
        <p className="mb-3 text-xs text-slate-500">Sign-ups are credited to where the person first came from (last 30 days). WhatsApp and some apps don&apos;t pass the link they came from, so those visits show as Direct unless the link is tagged (see below).</p>
        {!t.sources.length ? <p className="text-sm text-slate-400">No visits yet.</p> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm">
            <thead className="text-slate-400"><tr><th className="py-1">Platform</th><th>Visitors</th><th>Sign-ups</th><th>Sign-up rate</th><th>Depositors</th><th>Deposited</th></tr></thead>
            <tbody>{t.sources.map((s) => (
              <tr key={s.source} className="border-t border-white/5">
                <td className="py-2">{s.source}</td><td className="tabular-nums">{nf(s.visitors)}</td><td className="tabular-nums">{nf(s.signups)}</td>
                <td className="tabular-nums">{pct(s.signups, s.visitors)}</td><td className="tabular-nums">{nf(s.depositors)}</td><td className="tabular-nums">{rs(s.deposited)}</td>
              </tr>))}</tbody>
          </table></div>
        )}
      </Card>

      <div className="grid gap-6 md:grid-cols-3">
        <List title="Devices" rows={t.devices} fmt={(k) => k[0].toUpperCase() + k.slice(1)} />
        <List title="Countries" rows={t.countries} fmt={(k) => COUNTRY[k] ?? k} />
        <List title="Top pages" rows={t.pages} fmt={(k) => (k === "/" ? "Home" : k === "/auth.html" ? "Log in / sign up" : k === "/dashboard.html" ? "Dashboard" : k)} />
        <List title="Campaigns (utm_campaign)" rows={t.campaigns} />
        <List title="Referring sites" rows={t.referrers} />
      </div>

      <Card>
        <h2 className="mb-1 font-semibold">Make a tracked link</h2>
        <p className="mb-3 text-sm text-slate-400">Use a tagged link in every post or ad, so each platform and campaign shows up separately above.</p>
        <form className="grid gap-3 md:grid-cols-5">
          <input type="hidden" name="days" value={days} />
          <input name="us" required defaultValue={sp.us} placeholder="Platform, e.g. facebook" className={field} />
          <input name="um" defaultValue={sp.um} placeholder="Type, e.g. paid or post" className={field} />
          <input name="uc" defaultValue={sp.uc} placeholder="Campaign, e.g. nov-launch" className={field} />
          <select name="page" defaultValue={sp.page ?? "home"} className={field}><option value="home">Home page</option><option value="signup">Sign-up page</option></select>
          <button className={btn}>Make link</button>
        </form>
        {link && <p className="mt-3 break-all rounded-xl bg-white/5 px-4 py-3 font-mono text-sm text-[#3FD8E8]">{link}</p>}
      </Card>
    </div>
  );
}
