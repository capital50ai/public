import "server-only";
import type { PageName } from "@/lib/pages";

// The public address. www.capital50ai.space is the main one (the bare domain redirects to it).
export const SITE_URL = (process.env.SITE_URL || "https://www.capital50ai.space").replace(/\/$/, "");

const DESCRIPTION =
  "Six AI investment strategies in one app, with every monthly result published, wins and losses. Start from Rs 5,000; a 2.5% fee on profit only. Results can be negative.";

const PAGES: Record<PageName, { title: string; path: string; index: boolean; description: string }> = {
  index: { title: "Capital 50 AI · Six AI strategies, every monthly result published", path: "/", index: true, description: DESCRIPTION },
  auth: { title: "Log in or sign up · Capital 50 AI", path: "/auth.html", index: true, description: "Log in to Capital 50 AI or create an account with your Pakistani mobile number." },
  dashboard: { title: "Capital 50 AI · Dashboard", path: "/dashboard.html", index: false, description: DESCRIPTION },
};

const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

// Everything search engines and link previews read: title, description, canonical address, share image,
// icons, and the Organization data Google uses to show the logo next to the site in results.
export function seoHead(page: PageName): string {
  const p = PAGES[page];
  const url = SITE_URL + p.path;
  const org = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Organization", "@id": `${SITE_URL}/#org`, name: "Capital 50 AI", url: `${SITE_URL}/`, logo: `${SITE_URL}/icon-512.png` },
      { "@type": "WebSite", "@id": `${SITE_URL}/#site`, name: "Capital 50 AI", url: `${SITE_URL}/`, publisher: { "@id": `${SITE_URL}/#org` } },
    ],
  };
  return [
    `<title>${attr(p.title)}</title>`,
    `<meta name="description" content="${attr(p.description)}">`,
    `<meta name="robots" content="${p.index ? "index,follow,max-image-preview:large" : "noindex,nofollow"}">`,
    `<link rel="canonical" href="${url}">`,
    `<link rel="icon" href="/favicon.ico" sizes="48x48">`,
    `<link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png">`,
    `<link rel="apple-touch-icon" href="/apple-touch-icon.png">`,
    `<link rel="manifest" href="/manifest.webmanifest">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="Capital 50 AI">`,
    `<meta property="og:title" content="${attr(p.title)}">`,
    `<meta property="og:description" content="${attr(p.description)}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${SITE_URL}/og.png">`,
    `<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">`,
    `<meta property="og:locale" content="en_PK">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:image" content="${SITE_URL}/og.png">`,
    page === "index" ? `<script type="application/ld+json">${JSON.stringify(org).replace(/</g, "\\u003c")}</script>` : "",
  ].join("\n");
}
