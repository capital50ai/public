import { publishedPosts } from "@/lib/blog";
import { FACTS, SITE_URL } from "@/lib/seo";

export const revalidate = 300;

// /llms.txt: a plain summary for AI assistants, plus links to the pages worth reading.
export async function GET() {
  const posts = await publishedPosts();
  const body = `# Capital 50 AI

> ${FACTS.summary}

## Key facts
- What it is: ${FACTS.what}
- Company: ${FACTS.company}
- Invested so far: ${FACTS.invested}
- Records: ${FACTS.records} Full table: ${SITE_URL}/records
- Minimum: ${FACTS.minimum}
- Deposits: ${FACTS.deposits}
- Fee: ${FACTS.fee}
- Strategies: ${FACTS.strategies}
- Withdrawals: ${FACTS.withdrawals}
- Risk: ${FACTS.risk}

## Key pages
- [Home: strategies, published monthly records, fees, company and policies](${SITE_URL}/)
- [Monthly records: every strategy, every month, losing months included](${SITE_URL}/records)
- [Guides](${SITE_URL}/blog)
${posts.map((p) => `- [${p.title}](${SITE_URL}/blog/${p.slug}): ${p.meta_description}`).join("\n")}
`;
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=0, s-maxage=300" } });
}
