import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";
import { SETTINGS, settingOn } from "@/lib/site-settings";
import { toggleSetting } from "./actions";
import { AssistantSection } from "./assistant-section";

export const metadata = { title: "הגדרות האתר · ניהול" };

export default async function AdminSettings() {
  await requireAdmin();
  const guestOn = await settingOn("guestInvoiceCheck");
  const since = new Date(Date.now() - 30 * 24 * 3600_000);
  const [checks, claimed] = await Promise.all([
    db.guestCheck.count({ where: { createdAt: { gte: since } } }),
    db.guestCheck.count({ where: { createdAt: { gte: since }, claimedAt: { not: null } } }),
  ]);
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">הגדרות האתר</h1>
        <p className="text-sm text-muted">שינוי כאן חל מיד על כל האתר, ונרשם ביומן הפעולות.</p>
      </div>
      <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex max-w-2xl flex-col gap-1">
            <h2 className="text-lg font-semibold">{SETTINGS.guestInvoiceCheck.label}</h2>
            <p className="text-sm text-muted">
              מבקר בלי חשבון מצלם חשבונית ורואה כמה היה חוסך, בלי שמות הספקים. השמות נחשפים אחרי הרשמה, והבדיקה עוברת
              לחשבון. מיועד לתקופת גיוס הלקוחות: כשמתחילים לגבות תשלום, מכבים כאן. כל בדיקה היא קריאה ל-Claude ועולה
              כסף, ולכן מוגבלת ל-3 בשעה ו-8 ביום לכל כתובת, ול-300 ביום לכל האתר.
            </p>
            <p className="text-sm">
              ב-30 הימים האחרונים: {checks} בדיקות, {claimed} מהן המשיכו לחשבון.
            </p>
          </div>
          <form action={toggleSetting} className="flex items-center gap-3">
            <input type="hidden" name="key" value="guestInvoiceCheck" />
            <input type="hidden" name="on" value={guestOn ? "0" : "1"} />
            <span
              className={`rounded-full px-3 py-1 text-sm font-medium ${guestOn ? "bg-good-soft text-good" : "bg-sand text-muted"}`}
            >
              {guestOn ? "פועל" : "כבוי"}
            </span>
            <button
              className={`rounded-full px-4 py-2 text-sm font-medium ${guestOn ? "border border-border hover:bg-sand" : "bg-accent text-accent-ink hover:bg-accent-strong"}`}
            >
              {guestOn ? "לכבות" : "להפעיל"}
            </button>
          </form>
        </div>
      </section>
      <AssistantSection />
    </div>
  );
}
