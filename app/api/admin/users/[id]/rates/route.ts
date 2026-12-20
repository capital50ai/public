import { must, staffAction, text } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";

// Owner sets one affiliate's own commission rates (empty box = company default). Rules in set_affiliate_rates().
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return staffAction(req, ["owner"], `/admin/users/${id}`, async (staff, form) => {
    const rate = (k: string) => {
      const v = text(form, k, 12);
      if (v === "") return null;
      const n = Number(v.replace(",", "."));
      if (!Number.isFinite(n) || n < 0 || n > 100) throw new Error("Rates must be between 0% and 100%");
      return Math.round(n * 100) / 10000;
    };
    must(await createAdminClient().rpc("set_affiliate_rates", { p_staff: staff.userId, p_user: id, p_fee: rate("fee"), p_dep: rate("dep") }));
    return "IB rates saved. New commissions use them; amounts already earned don't change.";
  });
}
