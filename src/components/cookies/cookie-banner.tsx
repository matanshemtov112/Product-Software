import Link from "next/link";
import { saveCookieConsent } from "@/lib/cookies/actions";
import { getConsent } from "@/lib/cookies/server";
import { ConsentForm } from "./consent-form";

const btn = "rounded-full px-4 py-2 text-sm font-medium";

/**
 * באנר עוגיות: מוצג עד שהמבקר בוחר (או כשהבחירה פגה / המדיניות השתנתה).
 * "אישור" ו"רק הכרחיות" באותו גודל ובאותה בולטות. עובד בלי JavaScript (טופס + details).
 */
export async function CookieBanner() {
  if (await getConsent()) return null;
  return (
    <section
      aria-label="הודעה על עוגיות"
      className="sticky bottom-0 z-40 border-t border-border bg-surface/95 shadow-[0_-4px_16px_rgba(43,33,24,0.08)] backdrop-blur"
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <p className="text-sm">
            🍪 האתר משתמש בעוגיות הכרחיות להתחברות ולאבטחה. בעוגיות נוספות (העדפות, סטטיסטיקה, שיווק) נשתמש רק אם
            תסכימו, ואפשר לשנות את הבחירה בכל עת.{" "}
            <Link href="/cookies" className="text-accent-text underline">
              מדיניות העוגיות
            </Link>
          </p>
          <form action={saveCookieConsent} className="flex shrink-0 gap-2">
            <button name="choice" value="accept" className={`${btn} bg-accent text-accent-ink hover:bg-accent-strong`}>
              אישור
            </button>
            <button name="choice" value="reject" className={`${btn} bg-ink text-ink-foreground`}>
              רק הכרחיות
            </button>
          </form>
        </div>
        <details className="text-sm">
          <summary className="cursor-pointer text-accent-text underline">הגדרות לפי סוג</summary>
          <div className="mt-3">
            <ConsentForm current={null} />
          </div>
        </details>
      </div>
    </section>
  );
}
