import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
import { sendSms, smsText } from "../lib/sms";

describe("sms", () => {
  it("writes a short message without links", () => {
    const t = smsText("Withdrawal sent", "Rs 2,000 sent. Reference JC123.");
    expect(t).toBe("Capital 50 AI: Withdrawal sent. Rs 2,000 sent. Reference JC123. Open the app for details.");
    expect(smsText("x", "y".repeat(500)).length).toBe(300);
  });
  it("calls Twilio's Messages API with basic auth", async () => {
    const f = vi.fn(async () => new Response("{}", { status: 201 }));
    expect(await sendSms({ sid: "AC123", token: "tok", from: "+15005550006" }, "+923001234567", "hi", f as unknown as typeof fetch)).toBeNull();
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.twilio.com/2010-04-01/Accounts/AC123/Messages.json");
    expect((init.headers as Record<string, string>).authorization).toBe(`Basic ${Buffer.from("AC123:tok").toString("base64")}`);
    expect(String(init.body)).toBe("To=%2B923001234567&Body=hi&From=%2B15005550006");
  });
  it("reports Twilio's error", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ code: 21211, message: "Invalid 'To' Phone Number" }), { status: 400 }));
    expect(await sendSms({ sid: "AC1", token: "t", service: "MG1" }, "+92", "hi", f as unknown as typeof fetch)).toBe("400 21211 Invalid 'To' Phone Number");
  });
});
