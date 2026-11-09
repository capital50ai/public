import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

// Search engines and AI assistants (ChatGPT, Perplexity, Gemini, Claude, Bing) may read the public pages.
const AI_BOTS = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "Google-Extended", "ClaudeBot", "Claude-SearchBot", "Bingbot", "Applebot-Extended"];
const PRIVATE = ["/admin", "/api/", "/dashboard.html", "/p/", "/r/"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: ["/", "/auth.html", "/assets/", "/blog", "/records", "/llms.txt"], disallow: PRIVATE },
      { userAgent: AI_BOTS, allow: ["/", "/blog", "/records", "/llms.txt"], disallow: PRIVATE },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
