import "server-only";
import { unstable_cache } from "next/cache";
import { isLive } from "@/lib/backend";
import { createAdminClient, createPublicClient } from "@/lib/supabase/admin";

export type Post = {
  slug: string; title: string; meta_title: string; meta_description: string; body: string;
  author_name: string; author_bio: string; status: string; published_at: string | null; content_updated_at: string | null;
};
const COLS = "slug, title, meta_title, meta_description, body, author_name, author_bio, status, published_at, content_updated_at";

// Published posts only (RLS also enforces this for the public client). Cached; saving a post refreshes it.
export const publishedPosts = unstable_cache(async (): Promise<Post[]> => {
  if (!isLive()) return [];
  const { data, error } = await createPublicClient().from("blog_posts").select(COLS).eq("status", "published")
    .order("published_at", { ascending: false }).returns<Post[]>();
  if (error) { console.error("blog: load failed", error.message); return []; }
  return data;
}, ["blog-posts"], { revalidate: 300, tags: ["blog"] });

// Live figures dropped into posts, so a post never states out-of-date terms: {{affiliate_terms}}.
export const blogTokens = unstable_cache(async (): Promise<Record<string, string>> => {
  let fee = 0.15, dep = 0;
  if (isLive()) {
    const { data } = await createAdminClient().from("app_settings").select("key, value").in("key", ["affiliate_fee_share_rate", "affiliate_deposit_rate"]);
    for (const r of data ?? []) {
      if (r.key === "affiliate_fee_share_rate") fee = Number(r.value);
      if (r.key === "affiliate_deposit_rate") dep = Number(r.value);
    }
  }
  const pct = (x: number) => `${+(x * 100).toFixed(2)}%`;
  return {
    affiliate_terms: `Partners earn ${pct(fee)} of the platform fee paid by people they refer, so a referral earns nothing in a month without profit.` +
      (dep > 0 ? ` Capital 50 AI also pays partners ${pct(dep)} of each deposit their members make, from its own money: it is never taken from the member's deposit.`
               : " It's never a cut of anyone's deposit."),
  };
}, ["blog-tokens"], { revalidate: 300, tags: ["blog", "settings"] });

export const fillTokens = (s: string, t: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (m, k) => t[k] ?? m);

export const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Karachi" }) : "";
