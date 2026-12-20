import Link from "next/link";
import { requireStaffPage } from "@/lib/staff";
import { createAdminClient } from "@/lib/supabase/admin";
import { twilioConfig } from "@/lib/sms";
import { cryptoSetupProblems, nowpaymentsConfig } from "@/lib/payments/config";
import { monthLabel, rs, when } from "@/lib/admin";
import { Bars, btnGhost, Card, Flash, Stat, Title } from "./ui";

export const dynamic = "force-dynamic";

type Overview = {
  investors: number; verified: number; invested: number; affiliate_owed: number; deposits_month: number; paid_out_month: number;
  kyc_review: number; bank_pending: number; wd_open: number; wd_open_amount: number; tickets_open: number; frozen: number;
  last_close: string | null; fees_total: number; commission_total: number; demo_present: boolean;
  reconcile: { ok: boolean; at: string; stale: boolean; checks: { name: string; ok: boolean; detail: string }[] } | null;
};

const ACTION: Record<string, string> = {
  "profile.create": "New investor signed up", "deposit.credit": "Deposit credited", "deposit.failed": "Deposit failed", "deposit.expired": "Deposit expired",
  "deposit.bank_confirm_1": "Bank transfer: 1st confirmation", "deposit.bank_confirm_2": "Bank transfer: 2nd confirmation",
  "withdrawal.request": "Withdrawal requested", "withdrawal.approve": "Withdrawal approved", "withdrawal.reject": "Withdrawal rejected", "withdrawal.paid": "Withdrawal paid",
  "withdrawal.cancel": "Withdrawal cancelled", "kyc.submit": "Identity check submitted", "kyc.approve": "Identity verified", "kyc.reject": "Identity rejected", "kyc.verified": "Identity verified", "kyc.rejected": "Identity rejected",
  "month.close": "Month closed", "affiliate.void": "Commission voided", "affiliate.code": "Invite code changed",
};

type Stats = {
  deposits: { today: number; week: number; month: number; all: number; count_all: number; by_method: Record<string, number> };
  withdrawals: { week: number; month: number; all: number };
  people: { total: number; today: number; week: number; month: number; depositors: number; verified: number };
  logins: { today: number; week: number; month: number };
  visits: { today: number; week: number; month: number };
  funnel: { visitors: number; signups: number; verified: number; depositors: number };
  aum: { slug: string; name: string; value: number; investors: number }[];
  daily: { d: string; deposits: number; signups: number; visitors: number; logins: number }[];
};
const pct = (n: number, of: number) => (of ? `${((n / of) * 100).toFixed(1)}%` : "—");

export default async function AdminOverview({ searchParams }: { searchParams: Promise<{ done?: string; error?: string }> }) {
  const staff = await requireStaffPage();
  const { done, error } = await searchParams;
  const a = createAdminClient();
  const [{ data, error: e }, { data: tData }, { data: activity }, { data: smsQueued }, { data: sData }] = await Promise.all([
    a.rpc("admin_overview"),
    a.rpc("admin_traffic", { p_days: 7 }),
    a.from("audit_log").select("action, actor_role, at, after")
      .or("action.like.deposit.%,action.like.withdrawal.%,action.like.kyc.%,action.eq.profile.create,action.eq.month.close,action.like.affiliate.%")
      .order("at", { ascending: false }).limit(12),
    a.rpc("sms_queued"),
    a.rpc("admin_stats", { p_days: 30 }),
  ]);
  const st = sData as Stats | null;
  const smsOn = !!twilioConfig();
  const cryptoProblems = cryptoSetupProblems();
  const np = nowpaymentsConfig();
  if (e || !data) throw new Error(`overview failed: ${e?.message}`);
  const o = data as Overview;
  const tr = tData as { visitors: number; views: number; signups: number; depositors: number; sources: { source: string; visitors: number; signups: number }[] } | null;
  const r = o.reconcile;
  const stale = !r || r.stale;

  return (
    <div className="space-y-6">
      <Title title="Overview" sub={`Signed in as ${staff.email} (${staff.role}).`} />
      <Flash done={done} error={error} />

      <Card>
        <p className="text-sm">
          <b>Crypto deposits (USDT):</b>{" "}
          {cryptoProblems.length ? <span className="text-[#FFC75C]">off: {cryptoProblems.join("; ")}. Fix it in Vercel → Settings → Environment Variables (Production), then redeploy.</span>
            : <span className="text-[#4BE3C1]">on (live) · rate Rs {np?.rate} per USDT · {np && (np.feePct || np.feeFixed)
                ? `Capital 50 covers NOWPayments' fee (${np.feePct}% + $${np.feeFixed})` : "investors pay NOWPayments' fee"}</span>}
        </p>
      </Card>

      {st && (
        <>
          <h2 className="pt-2 text-sm font-semibold uppercase tracking-wide text-slate-400">Money</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Deposits today" value={rs(st.deposits.today)} sub={`7 days ${rs(st.deposits.week)}`} />
            <Stat label="Deposits, 30 days" value={rs(st.deposits.month)} sub={`All time ${rs(st.deposits.all)} · ${st.deposits.count_all} deposits`} />
            <Stat label="Withdrawn, 30 days" value={rs(st.withdrawals.month)} sub={`All time ${rs(st.withdrawals.all)}`} />
            <Stat label="Net flow, 30 days" value={rs(st.deposits.month - st.withdrawals.month)} sub="deposits minus withdrawals" warn={st.deposits.month - st.withdrawals.month < 0} />
          </div>

          <h2 className="pt-2 text-sm font-semibold uppercase tracking-wide text-slate-400">People and traffic</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Investors" value={st.people.total.toLocaleString("en-US")} sub={`+${st.people.today} today · +${st.people.week} in 7 days`} />
            <Stat label="Have deposited" value={st.people.depositors.toLocaleString("en-US")} sub={`${pct(st.people.depositors, st.people.total)} of investors · ${st.people.verified} verified`} />
            <Stat label="Logged in" value={st.logins.today.toLocaleString("en-US")} sub={`today · ${st.logins.week} in 7 days · ${st.logins.month} in 30`} />
            <Stat label="Site visitors" value={st.visits.today.toLocaleString("en-US")} sub={`today · ${st.visits.week} in 7 days · ${st.visits.month} in 30`} />
          </div>

          <Card>
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-semibold">Conversion, last 30 days</h2>
              <Link href="/admin/traffic" className="text-sm text-[#3FD8E8] hover:underline">By platform →</Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-4">
              {[["Visitors", st.funnel.visitors, null], ["Signed up", st.funnel.signups, st.funnel.visitors], ["Verified identity", st.funnel.verified, st.funnel.signups], ["First deposit", st.funnel.depositors, st.funnel.signups]].map(([k, n, of]) => (
                <div key={String(k)} className="rounded-xl bg-white/[.03] p-3">
                  <p className="text-xs text-slate-400">{k}</p>
                  <p className="text-xl font-semibold tabular-nums">{Number(n).toLocaleString("en-US")}</p>
                  {of != null && <p className="text-xs text-slate-500">{pct(Number(n), Number(of))} of {k === "Signed up" ? "visitors" : "sign-ups"}</p>}
                </div>
              ))}
            </div>
          </Card>

          <div className="grid gap-6 md:grid-cols-2">
            <Card><h2 className="mb-3 font-semibold">Deposits per day (Rs)</h2><Bars rows={st.daily} value={(d) => d.deposits} label="deposited" money /></Card>
            <Card><h2 className="mb-3 font-semibold">Sign-ups per day</h2><Bars rows={st.daily} value={(d) => d.signups} label="sign-ups" /></Card>
            <Card><h2 className="mb-3 font-semibold">Site visitors per day</h2><Bars rows={st.daily} value={(d) => d.visitors} label="visitors" /></Card>
            <Card><h2 className="mb-3 font-semibold">Investors logged in per day</h2><Bars rows={st.daily} value={(d) => d.logins} label="logged in" /></Card>
          </div>

          <Card>
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-semibold">Invested by strategy</h2>
              <Link href="/admin/strategies" className="text-sm text-[#3FD8E8] hover:underline">Daily P&amp;L →</Link>
            </div>
            <ul className="space-y-2 text-sm">
              {st.aum.map((s) => {
                const max = Math.max(1, ...st.aum.map((x) => Number(x.value)));
                return (
                  <li key={s.slug}>
                    <div className="flex justify-between gap-2"><span>{s.name}</span><span className="tabular-nums text-slate-300">{rs(s.value)} · {s.investors} investors</span></div>
                    <div className="mt-1 h-1.5 rounded bg-white/5"><div className="h-1.5 rounded bg-[#3FD8E8]/70" style={{ width: `${(Math.max(0, Number(s.value)) / max) * 100}%` }} /></div>
                  </li>
                );
              })}
            </ul>
          </Card>
          <h2 className="pt-2 text-sm font-semibold uppercase tracking-wide text-slate-400">Totals and queues</h2>
        </>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Invested (all holdings)" value={rs(o.invested)} sub={`${o.investors} investors · ${o.verified} verified`} />
        <Stat label="Affiliate earnings owed" value={rs(o.affiliate_owed)} sub={`${rs(o.commission_total)} credited in total`} />
        <Stat label="Deposits this month" value={rs(o.deposits_month)} sub={`Paid out ${rs(o.paid_out_month)}`} />
        <Stat label="Fees earned (all time)" value={rs(o.fees_total)} sub={o.last_close ? `Last closed: ${monthLabel(o.last_close)}` : "No month closed yet"} />
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Link href="/admin/kyc"><Stat label="Identity checks" value={o.kyc_review} sub="waiting for review" warn={o.kyc_review > 0} /></Link>
        <Link href="/admin/deposits"><Stat label="Bank transfers" value={o.bank_pending} sub="to confirm" warn={o.bank_pending > 0} /></Link>
        <Link href="/admin/withdrawals"><Stat label="Withdrawals" value={o.wd_open} sub={rs(o.wd_open_amount)} warn={o.wd_open > 0} /></Link>
        <Link href="/admin/tickets"><Stat label="Tickets" value={o.tickets_open} sub="waiting for a reply" warn={o.tickets_open > 0} /></Link>
        <Link href="/admin/users?filter=frozen"><Stat label="Frozen accounts" value={o.frozen} sub="on hold" /></Link>
      </div>

      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">
            Daily reconciliation{" "}
            {r && <span className={r.ok ? "text-[#4BE3C1]" : "text-[#FF6B8B]"}>{r.ok ? "· all checks pass" : "· MISMATCH FOUND"}</span>}
          </h2>
          {(staff.role === "owner" || staff.role === "finance") && (
            <form method="post" action="/api/admin/reconcile"><button className={btnGhost}>Run now</button></form>
          )}
        </div>
        {!r ? <p className="text-sm text-slate-400">Not run yet.</p> : (
          <>
            <p className={`mb-3 text-sm ${stale ? "text-[#FFC75C]" : "text-slate-400"}`}>
              Last run {when(r.at)}{stale ? " — over a day ago. Check the daily job (CRON_SECRET) in Vercel." : ""}
            </p>
            <ul className="space-y-1 text-sm">
              {r.checks.map((c) => (
                <li key={c.name} className="flex flex-wrap justify-between gap-2">
                  <span><span className={c.ok ? "text-[#4BE3C1]" : "text-[#FF6B8B]"}>{c.ok ? "Pass" : "FAIL"}</span> · {c.name}</span>
                  <span className="text-slate-400">{c.detail}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Traffic, last 7 days</h2><Link href="/admin/traffic" className="text-sm text-[#3FD8E8] hover:underline">Full report →</Link></div>
          {!tr ? <p className="text-sm text-slate-400">Run the latest database update to see traffic.</p> : (
            <>
              <p className="mb-3 text-sm text-slate-300">{tr.visitors.toLocaleString("en-US")} visitors · {tr.signups} sign-ups · {tr.depositors} made a deposit</p>
              <ul className="space-y-1 text-sm">
                {tr.sources.slice(0, 6).map((s) => (
                  <li key={s.source} className="flex justify-between gap-2"><span>{s.source}</span><span className="tabular-nums text-slate-400">{s.visitors} visitors · {s.signups} sign-ups</span></li>
                ))}
                {!tr.sources.length && <li className="text-slate-400">No visits yet.</li>}
              </ul>
            </>
          )}
        </Card>
        <Card>
          <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Latest activity</h2>{(staff.role === "owner" || staff.role === "compliance") && <Link href="/admin/audit" className="text-sm text-[#3FD8E8] hover:underline">Audit log →</Link>}</div>
          {!activity?.length ? <p className="text-sm text-slate-400">Nothing yet.</p> : (
            <ul className="space-y-1 text-sm">
              {activity.map((x, i) => (
                <li key={i} className="flex justify-between gap-2"><span>{ACTION[x.action] ?? x.action}</span><span className="shrink-0 text-slate-400">{when(x.at)}</span></li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm">
            <b>SMS alerts:</b>{" "}
            {smsOn ? <span className="text-[#4BE3C1]">on</span> : <span className="text-slate-400">off until the Twilio settings are added in Vercel</span>}
            {smsOn && <span className="text-slate-400"> · {Number(smsQueued ?? 0)} waiting</span>}
          </p>
          {smsOn && Number(smsQueued ?? 0) > 0 && staff.role !== "support" && (
            <form method="post" action="/api/admin/sms"><button className={btnGhost}>Send now</button></form>
          )}
        </div>
      </Card>

      {o.demo_present && (
        <Card className="border-[#FFC75C]/30">
          <p className="text-sm text-[#FFC75C]">
            The demo account (300 1234567) still exists. Remove it before launch: Settings → Launch checklist.
          </p>
        </Card>
      )}
    </div>
  );
}
