import Link from "next/link";
import { Card } from "@/components/form";
import { ConsentForm } from "@/components/cookies/consent-form";
import { CONSENT_VERSION } from "@/lib/cookies/consent";
import { CATEGORY_INFO, COOKIES, THIRD_PARTIES } from "@/lib/cookies/registry";
import { getConsent } from "@/lib/cookies/server";

export const metadata = { title: "מדיניות עוגיות" };
export const dynamic = "force-dynamic";

const dateFmt = new Intl.DateTimeFormat("he-IL", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jerusalem" });

/** מדיניות עוגיות + שינוי הבחירה. עובד בלי להתחבר */
export default async function CookiesPage() {
  const consent = await getConsent();
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <h1 className="text-2xl font-bold">מדיניות עוגיות</h1>
      <Card>
        <h2 className="mb-2 font-semibold">מה זה עוגיות?</h2>
        <p className="text-sm">
          עוגייה (Cookie) היא קובץ טקסט קטן שהאתר שומר בדפדפן שלכם. אנחנו משתמשים כרגע רק בעוגיות הכרחיות: כדי שתישארו
          מחוברים, כדי לאבטח את הכניסה, וכדי לזכור את הבחירה שלכם לגבי עוגיות. אין באתר כרגע עוגיות סטטיסטיקה, שיווק או
          פרסום, ואין מעקב אחריכם באתרים אחרים. אם נוסיף בעתיד עוגיות כאלה, הן יופעלו רק אחרי שתסכימו, ונשאל אתכם שוב.
        </p>
      </Card>

      <Card>
        <h2 className="mb-3 font-semibold">העוגיות באתר</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] text-start text-sm">
            <thead className="text-muted">
              <tr className="border-b border-border">
                <th className="py-2 text-start font-medium">שם</th>
                <th className="py-2 text-start font-medium">למה</th>
                <th className="py-2 text-start font-medium">כמה זמן</th>
                <th className="py-2 text-start font-medium">סוג</th>
              </tr>
            </thead>
            <tbody>
              {COOKIES.map((c) => (
                <tr key={c.name} className="border-b border-border align-top last:border-0">
                  <td className="whitespace-nowrap py-2 pe-4">
                    <span className="font-mono" dir="ltr">
                      {c.name}
                    </span>
                  </td>
                  <td className="py-2 pe-3">{c.purpose}</td>
                  <td className="py-2 pe-3">{c.duration}</td>
                  <td className="py-2">
                    {CATEGORY_INFO[c.category].label}
                    {c.category === "essential" ? <span className="block text-muted">לא דורשת הסכמה</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted">
          איננו שומרים בדפדפן מידע למעקב. בזיכרון הדפדפן נשמרים רק המיקום של כפתור העוזר החכם, והשיחה עם העוזר עד
          שסוגרים את הלשונית.
        </p>
      </Card>

      <Card>
        <h2 className="mb-2 font-semibold">שירותים חיצוניים</h2>
        <ul className="flex flex-col gap-2 text-sm">
          {THIRD_PARTIES.map((t) => (
            <li key={t.name}>
              <span className="font-semibold">{t.name}</span> <span className="text-muted">({t.where})</span>: {t.what}
            </li>
          ))}
        </ul>
      </Card>

      <Card id="settings">
        <h2 className="mb-1 font-semibold">הגדרות עוגיות</h2>
        <p className="mb-3 text-sm text-muted">
          {consent
            ? `הבחירה שלכם נשמרה ב-${dateFmt.format(new Date(consent.at))} (גרסת מדיניות ${consent.v}). אפשר לשנות או לבטל אותה כאן בכל עת.`
            : `עוד לא בחרתם (גרסת מדיניות ${CONSENT_VERSION}). עד שתבחרו פועלות רק העוגיות ההכרחיות.`}
        </p>
        <ConsentForm current={consent} />
        <p className="mt-3 text-xs text-muted">
          אפשר גם למחוק עוגיות בהגדרות הדפדפן. מחיקת עוגיית ההתחברות תנתק אתכם מהחשבון.
        </p>
      </Card>

      <p className="text-sm">
        מידע נוסף על השימוש במידע:{" "}
        <Link href="/privacy" className="text-accent-text underline">
          פרטיות ושימוש במידע
        </Link>
      </p>
    </div>
  );
}
