import "server-only";
import type { PageName } from "@/lib/pages";

// The public address. www.capital50ai.space is the main one (the bare domain redirects to it).
export const SITE_URL = (process.env.SITE_URL || "https://www.capital50ai.space").replace(/\/$/, "");

// One wording of the facts, used everywhere (home page block, llms.txt, Organization data): AI assistants
// repeat whatever is most consistent.
export const FACTS = {
  summary:
    "Online investment platform with six AI-run strategies and published monthly results. Deposits are made in USDT (crypto); minimum Rs 5,000 per strategy. Fee: 2.5% of a month's positive profit; no profit, no fee. Results can be negative.",
  what: "An online investment platform: you choose one of six AI-run strategies and follow the published results month by month.",
  deposits: "In USDT (TRC20 crypto) from your dashboard, converted at the rate shown before you pay. No deposit fee.",
  company: "Capital 50 AI, registered in Ecuador, registration no. 895897786.",
  invested: "US$13 million invested in Capital 50 AI's strategies, as reported by Capital 50 AI.",
  records: "Every strategy's monthly result is published, losing months included.",
  minimum: "Rs 5,000 per strategy.",
  fee: "2.5% of a month's positive profit on each holding. No profit, no fee. No deposit fee.",
  strategies: "Kitchen Money AI (a blend of the other five), Gold AI, Crypto AI, Ecom AI, Satellite AI, Prompts AI.",
  withdrawals: "From Rs 1,000, only to a bank or wallet in your own verified name, after CNIC and selfie identity checks.",
  risk: "You can lose money. Every strategy can have negative months. Past results do not predict future results.",
};

const escHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export function factsHtml(): string {
  const rows: [string, string][] = [["What it is", FACTS.what], ["Company", FACTS.company], ["Invested so far", FACTS.invested], ["Minimum", FACTS.minimum],
    ["Deposits", FACTS.deposits], ["Fee", FACTS.fee], ["Strategies", FACTS.strategies], ["Records", FACTS.records], ["Withdrawals", FACTS.withdrawals], ["Risk", FACTS.risk]];
  return `<dl class="facts reveal">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${escHtml(v)}</dd></div>`).join("")}</dl>`;
}

const DESCRIPTION =
  "Six AI investment strategies in one app, with every monthly result published, wins and losses. Start from Rs 5,000, deposited in USDT (crypto); a 2.5% fee on profit only. Results can be negative.";

const PAGES: Record<PageName, { title: string; path: string; index: boolean; description: string }> = {
  index: { title: "Capital 50 AI · Six AI strategies, every monthly result published", path: "/", index: true, description: DESCRIPTION },
  auth: { title: "Log in or sign up · Capital 50 AI", path: "/auth.html", index: true, description: "Log in to Capital 50 AI or create your account in about two minutes." },
  dashboard: { title: "Capital 50 AI · Dashboard", path: "/dashboard.html", index: false, description: DESCRIPTION },
};

// Official social profiles (comma-separated URLs in SOCIAL_LINKS), so Google and AI assistants link them to the company.
const SOCIAL = (process.env.SOCIAL_LINKS ?? "").split(",").map((s) => s.trim()).filter((s) => /^https:\/\//.test(s));

const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

// Everything search engines and link previews read: title, description, canonical address, share image,
// icons, and the Organization data Google uses to show the logo next to the site in results.
export function seoHead(page: PageName): string {
  const p = PAGES[page];
  const url = SITE_URL + p.path;
  const org = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "Organization", "@id": `${SITE_URL}/#org`, name: "Capital 50 AI", alternateName: "Capital 50", url: `${SITE_URL}/`,
        logo: { "@type": "ImageObject", "@id": `${SITE_URL}/#logo`, url: `${SITE_URL}/logo.png`, contentUrl: `${SITE_URL}/logo.png`, width: 600, height: 600, caption: "Capital 50 AI" },
        image: { "@id": `${SITE_URL}/#logo` },
        description: FACTS.summary, identifier: "Ecuador company registration 895897786",
        ...(SOCIAL.length ? { sameAs: SOCIAL } : {}) },
      { "@type": "WebSite", "@id": `${SITE_URL}/#site`, name: "Capital 50 AI", alternateName: ["Capital 50", "Capital50 AI"], url: `${SITE_URL}/`,
        publisher: { "@id": `${SITE_URL}/#org` } },
    ],
  };
  return [
    `<title>${attr(p.title)}</title>`,
    `<meta name="description" content="${attr(p.description)}">`,
    `<meta name="robots" content="${p.index ? "index,follow,max-image-preview:large" : "noindex,nofollow"}">`,
    `<link rel="canonical" href="${url}">`,
    `<link rel="icon" href="/favicon.ico" sizes="48x48">`,
    `<link rel="icon" type="image/png" sizes="96x96" href="/favicon-96.png">`,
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
