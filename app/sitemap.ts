import type { MetadataRoute } from "next";
import { publishedPosts } from "@/lib/blog";
import { SITE_URL } from "@/lib/seo";

export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const posts = await publishedPosts();
  return [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/records`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${SITE_URL}/blog`, changeFrequency: "weekly", priority: 0.7 },
    ...posts.map((p) => ({ url: `${SITE_URL}/blog/${p.slug}`, lastModified: p.content_updated_at ?? p.published_at ?? undefined, changeFrequency: "monthly" as const, priority: 0.6 })),
    { url: `${SITE_URL}/auth.html`, changeFrequency: "monthly", priority: 0.4 },
  ];
}
