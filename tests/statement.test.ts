import { describe, expect, it } from "vitest";
import { statementData, statementPdf, type Row } from "../lib/statement";

const names = new Map([["h1", "Gold AI"], ["h2", "Crypto AI"]]);
const r = (p: Partial<Row>): Row => ({ holding_id: "h1", type: "deposit", amount: 0, ym: "2026-09-01", created_at: "2026-09-01T05:00:00Z", ...p });
const rows: Row[] = [
  r({ amount: 15000, created_at: "2026-08-20T05:00:00Z" }),
  r({ type: "profit", amount: 6000, meta: { r: 40 }, created_at: "2026-10-01T05:00:00Z" }),
  r({ type: "fee", amount: -150, created_at: "2026-10-01T05:00:01Z" }),
  r({ holding_id: null, type: "affiliate_commission", amount: 22.5, created_at: "2026-10-01T05:00:02Z" }),
  r({ type: "withdrawal", amount: -2000, ym: "2026-10-01", created_at: "2026-10-21T05:00:00Z" }),
  r({ holding_id: null, type: "affiliate_payout", amount: -22.5, ym: "2026-10-01", created_at: "2026-10-21T05:00:00Z" }),
  r({ holding_id: "h2", amount: 5000, ym: "2026-11-01", created_at: "2026-10-25T05:00:00Z" }),
];

describe("statementData", () => {
  it("books a month: 15,000 at +40% closes at 20,850 after the 150 fee", () => {
    const s = statementData(rows, names, "2026-09", "2026-09");
    expect(s.lines).toEqual([{ strategy: "Gold AI", opening: 0, deposits: 15000, withdrawals: 0, pl: 6000, fee: 150, closing: 20850, r: 40 }]);
    expect(s.affiliate).toEqual({ opening: 0, earned: 22.5, paidOut: 0, closing: 22.5 });
    expect(s.closedMonth).toBe(true);
    expect(s.txns.map((t) => t.what)).toEqual(["Deposit", "Monthly profit", "Fee (2.5% of profit)", "Affiliate commission"]);
  });
  it("carries the closing balance into the next month and leaves later months out", () => {
    const s = statementData(rows, names, "2026-10", "2026-09");
    expect(s.total).toEqual({ opening: 20850, deposits: 0, withdrawals: 2000, pl: 0, fee: 0, closing: 18850 });
    expect(s.affiliate.closing).toBe(0);
    expect(s.closedMonth).toBe(false);
    expect(s.lines.map((l) => l.strategy)).toEqual(["Gold AI"]);
  });
  it("adds everything for all time", () => {
    const s = statementData(rows, names, "all", "2026-09");
    expect(s.total.closing).toBe(23850);
    expect(s.txns).toHaveLength(7);
  });
  it("renders a PDF, even with a name the standard font can't print", async () => {
    const pdf = await statementPdf(statementData(rows, names, "2026-09", "2026-09"), { name: "علی Raza", phone: "0300 1234567", code: "ALI42" });
    expect(Buffer.from(pdf.slice(0, 5)).toString()).toBe("%PDF-");
  });
});
