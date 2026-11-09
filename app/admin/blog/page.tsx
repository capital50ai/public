import Link from "next/link";
import { requireRolePage, when } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { btn, Card, field, Flash, Title } from "../ui";

export const dynamic = "force-dynamic";

export default async function BlogAdmin({ searchParams }: { searchParams: Promise<{ done?: string; error?: string }> }) {
  await requireRolePage(["owner"]);
  const { done, error } = await searchParams;
  const { data: posts } = await createAdminClient().from("blog_posts")
    .select("slug, title, status, published_at, updated_at, body, author_name, author_bio").order("created_at");
  const todo = (p: { title: string; body: string; author_name: string; author_bio: string }) =>
    (`${p.title} ${p.body} ${p.author_name} ${p.author_bio}`.match(/\[OWNER/g) ?? []).length;

  return (
    <div className="space-y-6">
      <Title title="Blog / guides" sub="Posts for Google and AI search. Each one stays a draft until you fill every [OWNER: ...] placeholder and publish it." />
      <Flash done={done} error={error} />
      <Card className="border-[#FFC75C]/30">
        <p className="text-sm text-[#FFC75C]">
          Get your lawyer&apos;s sign-off on SECP licensing before publishing posts aimed at Pakistani investors. SECP reports unlicensed
          investment platforms to Google and PTA, and reported sites can be removed from search.
        </p>
      </Card>
      <Card>
        <ul className="divide-y divide-white/10">
          {posts?.map((p) => (
            <li key={p.slug} className="flex flex-wrap items-baseline justify-between gap-2 py-3 text-sm">
              <span><Link href={`/admin/blog/${p.slug}`} className="text-[#3FD8E8] hover:underline">{p.title}</Link>
                <span className="text-slate-500"> · /blog/{p.slug}</span></span>
              <span className={p.status === "published" ? "text-[#4BE3C1]" : "text-slate-400"}>
                {p.status === "published" ? `Published ${when(p.published_at)}` : `Draft · ${todo(p)} placeholder${todo(p) === 1 ? "" : "s"} to fill`}
              </span>
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <h2 className="mb-3 font-semibold">New post</h2>
        <form method="post" action="/api/admin/blog" className="flex flex-wrap gap-2">
          <input type="hidden" name="op" value="new" />
          <input name="title" required minLength={5} maxLength={120} placeholder="Title, e.g. How to invest Rs 5,000 in Pakistan" className={`${field} min-w-72 flex-1`} />
          <button className={btn}>Create draft</button>
        </form>
      </Card>
    </div>
  );
}
