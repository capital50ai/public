// Monthly (or all-time) account statement, worked out from the investor's own ledger rows.
// statementData() is pure and unit-tested; statementPdf() only draws what it returns.
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from "pdf-lib";

export type Row = {
  holding_id: string | null; type: string; amount: number | string; ym: string; created_at: string;
  ref_type?: string | null; meta?: Record<string, unknown> | null;
};
export type Line = { strategy: string; opening: number; deposits: number; withdrawals: number; pl: number; fee: number; closing: number; r: number | null };
export type Txn = { date: string; what: string; strategy: string; amount: number };
export type Statement = {
  period: string;            // "2026-09" or "all"
  closedMonth: boolean;      // false = the month hasn't been closed yet (figures can still change)
  lines: Line[];
  total: Omit<Line, "strategy" | "r">;
  affiliate: { opening: number; earned: number; paidOut: number; closing: number };
  txns: Txn[];
};

const c = (n: number) => Math.round(n * 100) / 100;
const pkDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Karachi" });
const WHAT: Record<string, string> = {
  deposit: "Deposit", withdrawal: "Withdrawal", profit: "Monthly profit", loss: "Monthly loss", fee: "Fee (2.5% of profit)",
  affiliate_commission: "Affiliate commission", affiliate_payout: "Affiliate earnings withdrawn", adjustment: "Adjustment",
};

/**
 * @param rows       all of the investor's ledger rows
 * @param names      holding id -> strategy name
 * @param period     "YYYY-MM" or "all"
 * @param lastClosed latest closed month "YYYY-MM" (or null)
 */
export function statementData(rows: Row[], names: Map<string, string>, period: string, lastClosed: string | null): Statement {
  const ym = (r: Row) => r.ym.slice(0, 7);
  const before = (r: Row) => period !== "all" && ym(r) < period;
  const inPeriod = (r: Row) => period === "all" || ym(r) === period;
  const by = new Map<string, Line>();
  const aff = { opening: 0, earned: 0, paidOut: 0, closing: 0 };

  for (const r of rows) {
    const amt = Number(r.amount);
    if (!before(r) && !inPeriod(r)) continue;            // later months are not on this statement
    if (!r.holding_id) {
      if (before(r)) aff.opening += amt;
      else if (r.type === "affiliate_payout") aff.paidOut -= amt;
      else aff.earned += amt;
      continue;
    }
    const name = names.get(r.holding_id) ?? "Strategy";
    const l = by.get(name) ?? { strategy: name, opening: 0, deposits: 0, withdrawals: 0, pl: 0, fee: 0, closing: 0, r: null };
    if (before(r)) l.opening += amt;
    else if (r.type === "deposit") l.deposits += amt;
    else if (r.type === "withdrawal") l.withdrawals -= amt;
    else if (r.type === "profit" || r.type === "loss") { l.pl += amt; if (period !== "all" && r.meta?.r != null) l.r = Number(r.meta.r); }
    else if (r.type === "fee") l.fee -= amt;
    else l.pl += amt;                                     // adjustments count with results
    by.set(name, l);
  }
  const lines = [...by.values()].map((l) => ({
    ...l, opening: c(l.opening), deposits: c(l.deposits), withdrawals: c(l.withdrawals), pl: c(l.pl), fee: c(l.fee),
    closing: c(l.opening + l.deposits - l.withdrawals + l.pl - l.fee),
  })).filter((l) => l.opening || l.deposits || l.withdrawals || l.pl || l.fee).sort((a, b) => a.strategy.localeCompare(b.strategy));
  const sum = (k: keyof Omit<Line, "strategy" | "r">) => c(lines.reduce((a, l) => a + l[k], 0));
  aff.opening = c(aff.opening); aff.earned = c(aff.earned); aff.paidOut = c(aff.paidOut);
  aff.closing = c(aff.opening + aff.earned - aff.paidOut);

  const txns = rows.filter(inPeriod).sort((a, b) => a.created_at.localeCompare(b.created_at) || a.type.localeCompare(b.type)).map((r) => ({
    date: pkDate(r.created_at), what: WHAT[r.type] ?? r.type,
    strategy: r.holding_id ? names.get(r.holding_id) ?? "" : "Affiliate", amount: c(Number(r.amount)),
  }));
  return {
    period, closedMonth: period === "all" || (!!lastClosed && period <= lastClosed), lines,
    total: { opening: sum("opening"), deposits: sum("deposits"), withdrawals: sum("withdrawals"), pl: sum("pl"), fee: sum("fee"), closing: sum("closing") },
    affiliate: aff, txns,
  };
}

// ------------------------------------------------------------------ PDF
const INK = rgb(0.043, 0.122, 0.153), MUTED = rgb(0.353, 0.435, 0.471), TEAL = rgb(0, 0.475, 0.541), LINE = rgb(0.86, 0.9, 0.91);
// Standard PDF fonts only know Latin-1; anything else (e.g. Urdu letters in a name) prints as "?".
const safe = (s: string) => s.replace(/[^\x20-\x7E -ÿ–—·]/g, "?");
const money = (n: number) => `${n < 0 ? "-" : ""}Rs ${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const periodLabel = (p: string) =>
  p === "all" ? "All time" : new Date(`${p}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

export async function statementPdf(s: Statement, who: { name: string; phone: string; code: string }, logoPng?: Uint8Array): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Capital 50 AI statement - ${periodLabel(s.period)}`);
  doc.setAuthor("Capital 50 AI");
  const reg = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo = logoPng ? await doc.embedPng(logoPng) : null;
  let page: PDFPage = doc.addPage([595, 842]);
  let y = 800;
  const M = 40, W = 515;
  const text = (t: string, x: number, size = 9, f: PDFFont = reg, color = INK) => page.drawText(safe(t), { x, y, size, font: f, color });
  const right = (t: string, xr: number, size = 9, f: PDFFont = reg, color = INK) => page.drawText(safe(t), { x: xr - f.widthOfTextAtSize(safe(t), size), y, size, font: f, color });
  const rule = () => page.drawLine({ start: { x: M, y: y - 4 }, end: { x: M + W, y: y - 4 }, thickness: 0.5, color: LINE });
  const newPage = () => { page = doc.addPage([595, 842]); y = 800; };
  const need = (h: number) => { if (y - h < 70) newPage(); };

  // header
  if (logo) page.drawImage(logo, { x: M, y: y - 14, width: 34, height: 34 });
  text("Capital 50 AI", M + 42, 16, bold); y -= 16; text("Account statement", M + 42, 10, reg, MUTED); y += 16;
  right(periodLabel(s.period), M + W, 14, bold, TEAL); y -= 16;
  right(s.closedMonth ? "Month closed" : "Provisional: this month is not closed yet", M + W, 8, reg, MUTED);
  y -= 30;
  text("Investor", M, 8, reg, MUTED); text("Mobile", M + 220, 8, reg, MUTED); text("Generated", M + 380, 8, reg, MUTED); y -= 12;
  text(who.name, M, 10, bold); text(who.phone, M + 220, 10); text(new Date().toLocaleString("en-GB", { timeZone: "Asia/Karachi", dateStyle: "medium", timeStyle: "short" }), M + 380, 10);
  y -= 28;

  // summary by strategy
  text("Investments", M, 11, bold); y -= 16;
  // right edges of the six money columns (Opening ... Closing)
  const edge = [M + 200, M + 268, M + 336, M + 404, M + 455, M + W];
  const head = ["Opening", "Deposits", "Withdrawals", "Profit/loss", "Fee", "Closing"];
  text("Strategy", M, 8, bold, MUTED);
  head.forEach((h, i) => right(h, edge[i], 8, bold, MUTED));
  rule(); y -= 16;
  const row = (l: Omit<Line, "r"> & { r?: number | null }, f = reg) => {
    need(16);
    text(l.strategy + (l.r != null ? `  (${l.r > 0 ? "+" : ""}${l.r}%)` : ""), M, 8.5, f);
    [l.opening, l.deposits, l.withdrawals, l.pl, l.fee].forEach((v, i) => right(money(v), edge[i], 8.5, f));
    right(money(l.closing), edge[5], 8.5, bold);
    y -= 15;
  };
  if (!s.lines.length) { text("No investments in this period.", M, 8.5, reg, MUTED); y -= 15; }
  s.lines.forEach((l) => row(l));
  if (s.lines.length > 1) { rule(); y -= 14; row({ strategy: "Total", ...s.total }, bold); }
  y -= 14;

  // affiliate
  if (s.affiliate.opening || s.affiliate.earned || s.affiliate.paidOut) {
    need(60); text("Affiliate earnings", M, 11, bold); y -= 16;
    [["Opening", s.affiliate.opening], ["Commission earned", s.affiliate.earned], ["Withdrawn", -s.affiliate.paidOut], ["Closing", s.affiliate.closing]]
      .forEach(([k, v], i) => { text(String(k), M, 8.5, i === 3 ? bold : reg); right(money(Number(v)), M + 260, 8.5, i === 3 ? bold : reg); y -= 14; });
    y -= 10;
  }

  // transactions
  need(50); text("Transactions", M, 11, bold); y -= 16;
  text("Date", M, 8, bold, MUTED); text("Description", M + 90, 8, bold, MUTED); text("Strategy", M + 270, 8, bold, MUTED); right("Amount", M + W, 8, bold, MUTED);
  rule(); y -= 16;
  if (!s.txns.length) { text("No transactions in this period.", M, 8.5, reg, MUTED); y -= 14; }
  for (const t of s.txns) {
    need(14);
    text(t.date, M, 8.5); text(t.what, M + 90, 8.5); text(t.strategy, M + 270, 8.5);
    right(money(t.amount), M + W, 8.5, reg, t.amount < 0 ? rgb(0.64, 0.07, 0.25) : INK); y -= 13;
  }

  // footer on every page
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    const lines = [
      `Capital 50 AI · Registered in Ecuador, reg. no. 895897786 · Invite code ${who.code}`,
      "Figures come from your account ledger and the published monthly returns. Results can be negative; past results do not predict future results.",
      `Page ${i + 1} of ${pages.length}`,
    ];
    lines.forEach((l, k) => p.drawText(safe(l), { x: M, y: 46 - k * 11, size: 7, font: reg, color: MUTED }));
  });
  return doc.save();
}
