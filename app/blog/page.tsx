import type { Metadata } from "next";
import Link from "next/link";
import { fmtDate, publishedPosts } from "@/lib/blog";
import { SITE_URL } from "@/lib/seo";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Guides · Capital 50 AI",
  description: "Plain-language guides on investing in Pakistan: gold, AI strategies, fees, and how to check any investment app before you send money.",
  alternates: { canonical: `${SITE_URL}/blog` },
  openGraph: { title: "Guides · Capital 50 AI", url: `${SITE_URL}/blog`, siteName: "Capital 50 AI", images: [`${SITE_URL}/og.png`], type: "website" },
};

export default async function Blog() {
  const posts = await publishedPosts();
  return (
    <main className="wrap post">
      <h1>Guides</h1>
      <p className="meta">Honest, plain-language answers about investing in Pakistan. No promises of returns.</p>
      <div style={{ marginTop: 28 }}>
        {!posts.length && <p className="meta">The first guides are on their way.</p>}
        {posts.map((p) => (
          <Link key={p.slug} href={`/blog/${p.slug}`} className="card">
            <h2>{p.title}</h2>
            <p>{p.meta_description}</p>
            <p style={{ marginTop: 8, fontSize: 13 }}>{fmtDate(p.published_at)} · {p.author_name}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
