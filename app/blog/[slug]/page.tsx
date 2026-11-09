import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { blogTokens, fillTokens, fmtDate, publishedPosts } from "@/lib/blog";
import { renderMarkdown } from "@/lib/markdown";
import { SITE_URL } from "@/lib/seo";

export const revalidate = 300;

async function getPost(slug: string) {
  return (await publishedPosts()).find((p) => p.slug === slug) ?? null;
}

export async function generateStaticParams() {
  return (await publishedPosts()).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await getPost((await params).slug);
  if (!p) return { title: "Not found · Capital 50 AI" };
  const url = `${SITE_URL}/blog/${p.slug}`;
  return {
    title: p.meta_title, description: p.meta_description, alternates: { canonical: url },
    authors: [{ name: p.author_name }],
    openGraph: { type: "article", title: p.meta_title, description: p.meta_description, url, siteName: "Capital 50 AI", images: [`${SITE_URL}/og.png`],
      publishedTime: p.published_at ?? undefined, modifiedTime: p.content_updated_at ?? undefined },
    twitter: { card: "summary_large_image", images: [`${SITE_URL}/og.png`] },
  };
}

const ld = (o: unknown) => JSON.stringify(o).replace(/</g, "\\u003c");

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = await getPost((await params).slug);
  if (!p) notFound();
  const { html, headings, faq } = renderMarkdown(fillTokens(p.body, await blogTokens()));
  const url = `${SITE_URL}/blog/${p.slug}`;
  const updated = p.content_updated_at && p.published_at && p.content_updated_at.slice(0, 10) > p.published_at.slice(0, 10) ? p.content_updated_at : null;
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Article", headline: p.title, description: p.meta_description, url, mainEntityOfPage: url, image: `${SITE_URL}/og.png`,
        datePublished: p.published_at, dateModified: p.content_updated_at ?? p.published_at,
        author: { "@type": "Person", name: p.author_name, description: p.author_bio },
        publisher: { "@id": `${SITE_URL}/#org`, "@type": "Organization", name: "Capital 50 AI", logo: `${SITE_URL}/icon-512.png` } },
      ...(faq.length ? [{ "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }] : []),
      { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: "Guides", item: `${SITE_URL}/blog` },
        { "@type": "ListItem", position: 3, name: p.title, item: url } ] },
    ],
  };
  const toc = headings.filter((h) => h.level === 2);

  return (
    <main className="wrap post">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ld(data) }} />
      <p className="meta" style={{ marginTop: 24 }}><Link href="/blog">Guides</Link></p>
      <h1>{p.title}</h1>
      <p className="meta">
        By {p.author_name} · Published {fmtDate(p.published_at)}{updated ? ` · Updated ${fmtDate(updated)}` : ""}
      </p>
      {toc.length > 3 && (
        <nav className="toc" aria-label="On this page"><b>On this page</b>
          <ol>{toc.map((h) => <li key={h.id}><a href={`#${h.id}`}>{h.text}</a></li>)}</ol>
        </nav>
      )}
      <article dangerouslySetInnerHTML={{ __html: html }} />
      <div className="risk">Investing carries risk. You can lose some or all of the money you invest. Past results do not predict future results. Nothing here is investment advice.</div>
      <div className="author">
        <img src="/icon-192.png" alt="" width={44} height={44} style={{ borderRadius: 999, flex: "none" }} />
        <div><b>{p.author_name}</b><br /><span className="meta">{p.author_bio}</span></div>
      </div>
    </main>
  );
}
