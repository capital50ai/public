import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

// SMS copies of notifications, through Twilio. Off until these are set in Vercel:
//   TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM (a number or sender name) or TWILIO_MESSAGING_SERVICE_SID
export type TwilioConfig = { sid: string; token: string; from?: string; service?: string };
export function twilioConfig(): TwilioConfig | null {
  const sid = process.env.TWILIO_ACCOUNT_SID, token = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM, service = process.env.TWILIO_MESSAGING_SERVICE_SID;
  return sid && token && (from || service) ? { sid, token, from, service } : null;
}

// Plain text, no links (an SMS with a link looks like phishing), at most two SMS segments.
export const smsText = (title: string, body: string) =>
  `Capital 50 AI: ${title}.${body ? ` ${body}` : ""} Open the app for details.`.replace(/\s+/g, " ").slice(0, 300);

export async function sendSms(cfg: TwilioConfig, to: string, text: string, f: typeof fetch = fetch): Promise<string | null> {
  const form = new URLSearchParams({ To: to, Body: text, ...(cfg.service ? { MessagingServiceSid: cfg.service } : { From: cfg.from! }) });
  const res = await f(`https://api.twilio.com/2010-04-01/Accounts/${cfg.sid}/Messages.json`, {
    method: "POST",
    headers: { authorization: `Basic ${Buffer.from(`${cfg.sid}:${cfg.token}`).toString("base64")}`, "content-type": "application/x-www-form-urlencoded" },
    body: form,
  });
  if (res.ok) return null;
  const j = (await res.json().catch(() => ({}))) as { message?: string; code?: number };
  return `${res.status} ${j.code ?? ""} ${j.message ?? ""}`.trim();
}

// Texts queued notifications (claimed in batches so two servers never send the same one).
// Returns how many were sent. Safe to call any time; does nothing without Twilio settings.
export async function flushSms(max = 40): Promise<number> {
  const cfg = twilioConfig();
  if (!cfg) return 0;
  const admin = createAdminClient();
  let sent = 0;
  while (sent < max) {
    const { data, error } = await admin.rpc("claim_sms_batch", { p_limit: Math.min(20, max - sent) });
    if (error) { console.error("sms: claim failed", error.message); break; }
    const batch = (data ?? []) as { id: string; phone: string | null; title: string; body: string }[];
    if (!batch.length) break;
    for (const n of batch) {
      const err = n.phone ? await sendSms(cfg, n.phone, smsText(n.title, n.body)).catch((e: Error) => e.message) : "no phone";
      if (err) console.error("sms: send failed", n.id, err);
      await admin.rpc("sms_result", { p_id: n.id, p_status: err ? `failed: ${err}` : "sent" });
      if (!err) sent++;
    }
  }
  return sent;
}
