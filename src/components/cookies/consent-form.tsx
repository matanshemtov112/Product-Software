import { saveCookieConsent } from "@/lib/cookies/actions";
import { OPTIONAL_CATEGORIES, type Consent } from "@/lib/cookies/consent";
import { CATEGORY_INFO, categoryInUse } from "@/lib/cookies/registry";

const btn = "rounded-full px-4 py-2 text-sm font-medium";

/** הגדרות לפי קטגוריה. משמש בבאנר (בתוך "הגדרות") ובעמוד /cookies */
export function ConsentForm({ current }: { current: Consent | null }) {
  return (
    <form action={saveCookieConsent} className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2">
        <li className="flex items-start gap-3 rounded-lg bg-sand/60 p-3">
          <input type="checkbox" checked disabled className="mt-1 size-4" aria-label={CATEGORY_INFO.essential.label} />
          <div className="text-sm">
            <p className="font-semibold">{CATEGORY_INFO.essential.label} (תמיד פעילות)</p>
            <p className="text-muted">{CATEGORY_INFO.essential.description}</p>
          </div>
        </li>
        {OPTIONAL_CATEGORIES.map((c) => (
          <li key={c}>
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3">
              <input
                type="checkbox"
                name={c}
                defaultChecked={current?.[c] ?? false}
                className="mt-1 size-4 accent-accent"
              />
              <span className="text-sm">
                <span className="block font-semibold">
                  {CATEGORY_INFO[c].label}
                  {categoryInUse(c) ? null : <span className="ms-2 font-normal text-muted">(לא בשימוש כרגע)</span>}
                </span>
                <span className="block text-muted">{CATEGORY_INFO[c].description}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <button name="choice" value="custom" className={`${btn} bg-ink text-ink-foreground`}>
          שמירת הבחירה
        </button>
        <button name="choice" value="accept" className={`${btn} border border-border hover:bg-sand`}>
          אישור הכל
        </button>
        <button name="choice" value="reject" className={`${btn} border border-border hover:bg-sand`}>
          רק הכרחיות
        </button>
      </div>
    </form>
  );
}
