// Works out where a visit came from, from the referring site and any utm_ tags or ad click ids.
// Pure (no I/O) so it is unit-tested.

// First-party cookie with the first source a visitor came from (30 days), read at sign-up.
export const SOURCE_COOKIE = "c50_src";

export type Visit = {
  referrer: string;        // document.referrer
  host: string;            // our own host, to tell internal clicks apart
  utmSource?: string; utmMedium?: string; utmCampaign?: string;
  gclid?: boolean; fbclid?: boolean; ttclid?: boolean;
  invite?: boolean;        // arrived through an /r/CODE invite link
};
export type Source = { source: string; medium: string; campaign: string | null; referrerHost: string | null; landing: boolean };

// referrer host or utm_source spelling -> platform
const PLATFORMS: [RegExp, string, string][] = [
  [/(^|\.)google\.|^googleads|^g$/, "Google", "organic"],
  [/(^|\.)bing\.com$|^bing$/, "Bing", "organic"],
  [/(^|\.)yahoo\.|^yahoo$/, "Yahoo", "organic"],
  [/(^|\.)duckduckgo\.com$/, "DuckDuckGo", "organic"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$|^(fb|facebook|meta)$/, "Facebook", "social"],
  [/(^|\.)instagram\.com$|^(ig|insta|instagram)$/, "Instagram", "social"],
  [/(^|\.)(whatsapp\.com|wa\.me)$|^(wa|whatsapp)$/, "WhatsApp", "social"],
  [/(^|\.)tiktok\.com$|^(tt|tiktok)$/, "TikTok", "social"],
  [/(^|\.)(youtube\.com|youtu\.be)$|^(yt|youtube)$/, "YouTube", "social"],
  [/(^|\.)(twitter\.com|x\.com|t\.co)$|^(x|twitter)$/, "X (Twitter)", "social"],
  [/(^|\.)(linkedin\.com|lnkd\.in)$|^linkedin$/, "LinkedIn", "social"],
  [/(^|\.)(t\.me|telegram\.org|telegram\.me)$|^(tg|telegram)$/, "Telegram", "social"],
  [/(^|\.)snapchat\.com$|^snapchat$/, "Snapchat", "social"],
  [/(^|\.)reddit\.com$|^reddit$/, "Reddit", "social"],
  [/(^|\.)pinterest\.|^pinterest$/, "Pinterest", "social"],
  [/^(email|newsletter|mail)$|(^|\.)(mail\.google\.com|outlook\.live\.com)$/, "Email", "email"],
];

const clean = (s: string | undefined, max: number) => (s ?? "").trim().slice(0, max);
function platform(key: string): [string, string] | null {
  const k = key.toLowerCase().replace(/^www\./, "");
  for (const [re, name, medium] of PLATFORMS) if (re.test(k)) return [name, medium];
  return null;
}
function hostOf(url: string): string | null {
  try { return new URL(url).hostname.toLowerCase().replace(/^www\./, "") || null; } catch { return null; }
}

export function classify(v: Visit): Source {
  const ref = hostOf(v.referrer);
  const own = v.host.toLowerCase().replace(/^www\./, "").replace(/:\d+$/, "");
  const internal = !!ref && (ref === own || ref.endsWith("." + own) || ref.endsWith(".vercel.app") && own.endsWith(".vercel.app"));
  const campaign = clean(v.utmCampaign, 80) || null;
  const utm = clean(v.utmSource, 40);
  const paidMedium = /^(cpc|ppc|paid|paidsocial|paid_social|ads?|display|cpm)$/i.test(clean(v.utmMedium, 20));

  if (utm) {
    const p = platform(utm);
    const name = p ? p[0] : utm.charAt(0).toUpperCase() + utm.slice(1);
    const medium = paidMedium || v.gclid || v.fbclid || v.ttclid ? "paid" : clean(v.utmMedium, 20).toLowerCase() || (p ? p[1] : "referral");
    return { source: name, medium, campaign, referrerHost: internal ? null : ref, landing: true };
  }
  if (v.gclid) return { source: "Google", medium: "paid", campaign, referrerHost: ref, landing: true };
  if (v.fbclid) return { source: ref && /instagram/.test(ref) ? "Instagram" : "Facebook", medium: "social", campaign, referrerHost: ref, landing: true };
  if (v.ttclid) return { source: "TikTok", medium: "paid", campaign, referrerHost: ref, landing: true };
  if (internal) return { source: "Internal", medium: "internal", campaign: null, referrerHost: null, landing: false };
  if (v.invite) return { source: "Invite link", medium: "invite", campaign, referrerHost: ref, landing: true };
  if (!ref) return { source: "Direct", medium: "direct", campaign, referrerHost: null, landing: true };
  const p = platform(ref);
  return p ? { source: p[0], medium: p[1], campaign, referrerHost: ref, landing: true }
           : { source: ref, medium: "referral", campaign, referrerHost: ref, landing: true };
}

export function deviceOf(ua: string): "mobile" | "tablet" | "desktop" {
  if (/iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua)) return "tablet";
  if (/Mobi|iPhone|iPod|Android|BlackBerry|Opera Mini|IEMobile/i.test(ua)) return "mobile";
  return "desktop";
}

export const isBot = (ua: string) =>
  !ua || /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp\/|lighthouse|headless|curl|wget|python|monitor/i.test(ua);
