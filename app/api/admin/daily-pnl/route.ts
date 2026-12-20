import { revalidateTag } from "next/cache";
import { must, staffAction, text } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";

// Save the day's month-to-date result for each strategy (owner/compliance; checks in save_daily_pnl()).
export async function POST(req: Request) {
  return staffAction(req, ["owner", "compliance"], "/admin/strategies", async (staff, form) => {
    const day = text(form, "day", 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("Pick a day");
    const rows = [...form.keys()].filter((k) => k.startsWith("mtd_")).map((k) => ({ slug: k.slice(4), mtd: text(form, k, 12) }))
      .filter((r) => r.mtd !== "");
    for (const r of rows) if (!Number.isFinite(Number(r.mtd))) throw new Error(`Enter ${r.slug} as a number, e.g. 6.4 or -1.2`);
    const n = must(await createAdminClient().rpc("save_daily_pnl", { p_staff: staff.userId, p_day: day, p_rows: rows, p_note: text(form, "note", 200) }));
    revalidateTag("returns", { expire: 0 });
    return `Saved ${n} strateg${n === 1 ? "y" : "ies"} for ${day}. Investors now see the new month-to-date figures.`;
  });
}
