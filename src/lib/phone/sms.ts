/**
 * שליחת SMS. הספק נקבע ב-SMS_PROVIDER:
 * - "demo": בלי שליחה אמיתית; הקוד מוצג במסך האימות. ברירת המחדל בפיתוח (לא בייצור).
 * - "twilio": שליחה דרך Twilio (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, ו-TWILIO_FROM או TWILIO_MESSAGING_SERVICE_SID).
 * - "off": בלי אימות טלפון.
 * בלי הגדרה בייצור: אין אימות טלפון, עד שמחברים ספק. ספק ישראלי (InforU, 019) יתחבר כאן באותה צורה.
 */
export type SmsProvider = "demo" | "twilio";

export function smsProvider(env: Record<string, string | undefined> = process.env): SmsProvider | null {
  const setting = env.SMS_PROVIDER?.trim().toLowerCase();
  if (setting === "off") return null;
  if (setting === "demo") return "demo";
  if (setting === "twilio") return "twilio";
  // בלי הגדרה: אימות הטלפון כבוי (גם במחשב מקומי). מפעילים עם SMS_PROVIDER=demo או twilio
  return null;
}

export const phoneVerificationEnabled = () => smsProvider() !== null;

/** שולח הודעה; מחזיר שגיאה בעברית אם השליחה נכשלה */
export async function sendSms(to: string, body: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const provider = smsProvider();
  if (provider === "demo") {
    console.info(`[sms demo] ${to}: ${body}`);
    return { ok: true };
  }
  if (provider === "twilio") {
    const sid = process.env.TWILIO_ACCOUNT_SID;
    const token = process.env.TWILIO_AUTH_TOKEN;
    const from = process.env.TWILIO_FROM;
    const service = process.env.TWILIO_MESSAGING_SERVICE_SID;
    if (!sid || !token || (!from && !service))
      return { ok: false, error: "שירות ההודעות לא מוגדר. פנו לצוות הפלטפורמה." };
    const form = new URLSearchParams({ To: to, Body: body });
    if (service) form.set("MessagingServiceSid", service);
    else form.set("From", from!);
    try {
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form,
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) return { ok: true };
      console.error("sms failed", res.status, await res.text().catch(() => ""));
    } catch (e) {
      console.error("sms failed", e);
    }
    return { ok: false, error: "לא הצלחנו לשלוח את ההודעה. נסו שוב בעוד דקה." };
  }
  return { ok: false, error: "אימות טלפון לא פעיל" };
}
