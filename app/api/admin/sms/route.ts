import { staffAction } from "@/lib/admin";
import { flushSms, twilioConfig } from "@/lib/sms";

// Send queued SMS now (e.g. right after closing a month with many investors).
export async function POST(req: Request) {
  return staffAction(req, ["owner", "compliance", "finance"], "/admin", async () => {
    if (!twilioConfig()) throw new Error("SMS is off: add the Twilio settings in Vercel first");
    return `Sent ${await flushSms(100)} SMS.`;
  });
}
