import { describe, expect, it } from "vitest";
import { classify, deviceOf, isBot } from "../lib/traffic";

const host = "www.capital50ai.space";
describe("classify", () => {
  it("names the platform from the referring site", () => {
    expect(classify({ referrer: "https://www.google.com/", host }).source).toBe("Google");
    expect(classify({ referrer: "https://www.google.com.pk/", host })).toMatchObject({ source: "Google", medium: "organic" });
    expect(classify({ referrer: "https://l.facebook.com/l.php?u=x", host })).toMatchObject({ source: "Facebook", medium: "social" });
    expect(classify({ referrer: "https://l.instagram.com/", host }).source).toBe("Instagram");
    expect(classify({ referrer: "https://t.co/abc", host }).source).toBe("X (Twitter)");
    expect(classify({ referrer: "https://www.tiktok.com/", host }).source).toBe("TikTok");
    expect(classify({ referrer: "https://somesite.pk/post", host })).toMatchObject({ source: "somesite.pk", medium: "referral" });
  });
  it("prefers utm tags and spots paid clicks", () => {
    expect(classify({ referrer: "", host, utmSource: "fb", utmMedium: "cpc", utmCampaign: "launch" }))
      .toMatchObject({ source: "Facebook", medium: "paid", campaign: "launch" });
    expect(classify({ referrer: "", host, utmSource: "whatsapp" })).toMatchObject({ source: "WhatsApp", medium: "social" });
    expect(classify({ referrer: "https://www.google.com/", host, gclid: true })).toMatchObject({ source: "Google", medium: "paid" });
    expect(classify({ referrer: "", host, utmSource: "dawn_news" }).source).toBe("Dawn_news");
  });
  it("tells direct, invite and internal visits apart", () => {
    expect(classify({ referrer: "", host })).toMatchObject({ source: "Direct", landing: true });
    expect(classify({ referrer: "", host, invite: true }).source).toBe("Invite link");
    expect(classify({ referrer: "https://www.capital50ai.space/", host })).toMatchObject({ source: "Internal", landing: false });
    expect(classify({ referrer: "https://capital50ai.space/auth.html", host }).landing).toBe(false);
  });
});

describe("device and bots", () => {
  it("reads the browser", () => {
    expect(deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Mobile/15E148")).toBe("mobile");
    expect(deviceOf("Mozilla/5.0 (Linux; Android 14; SM-X200) AppleWebKit Safari")).toBe("tablet");
    expect(deviceOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130")).toBe("desktop");
    expect(isBot("Googlebot/2.1")).toBe(true);
    expect(isBot("WhatsApp/2.23.20.0")).toBe(true);
    expect(isBot("Mozilla/5.0 (iPhone) Mobile Safari")).toBe(false);
  });
});
