import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRolePage, when } from "@/lib/admin";
import { blogTokens, fillTokens } from "@/lib/blog";
import { renderMarkdown } from "@/lib/markdown";
import { createAdminClient } from "@/lib/supabase/admin";
import { btn, btnGhost, Card, field, Flash, Title } from "../../ui";

export const dynamic = "force-dynamic";

export default async function EditPost({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ done?: string; error?: string }> }) {
  await requireRolePage(["owner"]);
  const { slug } = await params;
  const { done, error } = await searchParams;
  const { data: p } = await createAdminClient().from("blog_posts").select("*").eq("slug", slug).maybeSingle();
  if (!p) notFound();
  const { html } = renderMarkdown(fillTokens(p.body, await blogTokens()));
  const todo = (`${p.title} ${p.body} ${p.author_name} ${p.author_bio}`.match(/\[OWNER[^\]]*\]/g) ?? []);
  const label = "block text-xs text-slate-400";

  return (
    <div className="space-y-6">
      <Link href="/admin/blog" className="text-sm text-slate-400 hover:text-white">← Blog</Link>
      <Title title={p.title} sub={`/blog/${p.slug} · ${p.status === "published" ? `published ${when(p.published_at)}` : "draft"}`} />
      <Flash done={done} error={error} />
      {!!todo.length && (
        <Card className="border-[#FFC75C]/30">
          <p className="mb-2 text-sm text-[#FFC75C]">{todo.length} placeholder{todo.length === 1 ? "" : "s"} left before this can be published:</p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-300">{todo.map((t, i) => <li key={i}>{t}</li>)}</ul>
        </Card>
      )}
      <Card>
        <form method="post" action="/api/admin/blog" className="space-y-3">
          <input type="hidden" name="slug" value={p.slug} />
          <label className={label}>Title (shown on the page)<input name="title" defaultValue={p.title} maxLength={120} required className={`${field} mt-1 w-full`} /></label>
          <label className={label}>Search title (up to 70 characters)<input name="meta_title" defaultValue={p.meta_title} maxLength={70} required className={`${field} mt-1 w-full`} /></label>
          <label className={label}>Search description (up to 170 characters)<input name="meta_description" defaultValue={p.meta_description} maxLength={170} required className={`${field} mt-1 w-full`} /></label>
          <div className="grid gap-3 md:grid-cols-2">
            <label className={label}>Author name<input name="author_name" defaultValue={p.author_name} maxLength={80} className={`${field} mt-1 w-full`} /></label>
            <label className={label}>Author bio (one real line)<input name="author_bio" defaultValue={p.author_bio} maxLength={200} className={`${field} mt-1 w-full`} /></label>
          </div>
          <label className={label}>Text (Markdown: ## question heading, then a 40–60 word direct answer; - lists; | tables |; **bold**; [link](/blog/...))
            <textarea name="body" defaultValue={p.body} rows={24} className={`${field} mt-1 w-full font-mono text-xs leading-relaxed`} />
          </label>
          <p className="text-xs text-slate-500">{"{{affiliate_terms}}"} is replaced with the current commission terms from Settings.</p>
          <div className="flex flex-wrap gap-2">
            <button name="op" value="save" className={btnGhost}>Save draft</button>
            <button name="op" value="publish" className={btn}>{p.status === "published" ? "Update published post" : "Publish"}</button>
            {p.status === "published" && <button name="op" value="unpublish" className={btnGhost}>Unpublish</button>}
            {p.status === "published" && <a href={`/blog/${p.slug}`} target="_blank" className={btnGhost}>View live</a>}
          </div>
        </form>
      </Card>
      <Card>
        <h2 className="mb-3 font-semibold">Preview</h2>
        <div className="rounded-xl bg-white p-6 text-[15px] leading-relaxed text-slate-900 [&_a]:text-teal-700 [&_h2]:mb-2 [&_h2]:mt-6 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:mt-4 [&_h3]:font-bold [&_li]:ml-5 [&_li]:list-disc [&_p]:mb-3 [&_td]:border [&_td]:p-2 [&_th]:border [&_th]:bg-slate-100 [&_th]:p-2 [&_table]:mb-3"
          dangerouslySetInnerHTML={{ __html: html }} />
      </Card>
    </div>
  );
}
