import { revalidateTag } from "next/cache";
import { must, staffAction, text } from "@/lib/admin";
import { slugify } from "@/lib/markdown";
import { createAdminClient } from "@/lib/supabase/admin";

// Create, save, publish or unpublish a blog post (owner only; rules in save_blog_post()).
export async function POST(req: Request) {
  const form = await req.clone().formData();
  const op = String(form.get("op") ?? "save");
  const slug = op === "new" ? slugify(String(form.get("title") ?? "")) : String(form.get("slug") ?? "");
  return staffAction(req, ["owner"], op === "new" ? `/admin/blog/${slug}` : `/admin/blog/${slug}`, async (staff, f) => {
    const a = createAdminClient();
    if (op === "new") {
      if (slug.length < 3) throw new Error("Give the post a longer title");
      const { data: exists } = await a.from("blog_posts").select("slug").eq("slug", slug).maybeSingle();
      if (exists) throw new Error("A post with this address already exists");
      const title = text(f, "title", 120);
      must(await a.rpc("save_blog_post", { p_staff: staff.userId, p_slug: slug, p_title: title, p_meta_title: title.slice(0, 70),
        p_meta_description: "[OWNER: one or two sentences for Google, 120–160 characters]",
        p_body: "## [OWNER: first question your reader asks?]\n\n[OWNER: a 40–60 word direct answer.]",
        p_author_name: "[OWNER: author name]", p_author_bio: "[OWNER: one-line author bio]", p_publish: false }));
      return "Draft created.";
    }
    let body = text(f, "body", 60000);
    if (op === "unpublish") body = body || " ";
    const r = must(await a.rpc("save_blog_post", {
      p_staff: staff.userId, p_slug: slug, p_title: text(f, "title", 120), p_meta_title: text(f, "meta_title", 70),
      p_meta_description: text(f, "meta_description", 170), p_body: body, p_author_name: text(f, "author_name", 80),
      p_author_bio: text(f, "author_bio", 200), p_publish: op === "publish",
    }));
    revalidateTag("blog", { expire: 0 });
    return r === "published" ? "Published. Request indexing for it in Google Search Console." : op === "unpublish" ? "Unpublished: it's a draft again." : "Draft saved.";
  });
}
