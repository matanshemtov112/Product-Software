import Link from "next/link";
import { Card } from "@/components/form";
import { MIN_BUSINESSES, WINDOW_DAYS } from "@/lib/supplier/demand";
import { INVOICE_RETENTION_DAYS as RETENTION_DAYS } from "@/lib/invoices/retention";
import { LEGAL_DOCS } from "@/lib/legal/documents";
import { privacyContact } from "@/lib/privacy/contact";
import { RETENTION } from "@/lib/privacy/retention";

/** ספקי שירות שמקבלים מידע כדי להפעיל את האתר (עובדות; הנוסח המשפטי ייכתב ע״י עו״ד) */
const PROCESSORS = [
  { name: "Supabase", what: "מסד הנתונים והתחברות עם Google או SMS", where: "האיחוד האירופי (פרנקפורט)" },
  { name: "Anthropic", what: "קריאת חשבוניות וזיהוי מוצרים בצילום (רק כשמשתמשים בזה)", where: "ארה״ב" },
  { name: "Resend", what: "שליחת אימיילים", where: "ארה״ב" },
  { name: "Twilio", what: "שליחת קוד אימות ב-SMS", where: "ארה״ב" },
];

export const metadata = { title: "פרטיות ושימוש במידע" };

/** איך המערכת משתמשת במידע של עסקים וספקים. עובד בלי להתחבר */
export default function PrivacyPage() {
  const contact = privacyContact();
  const retention = [
    { what: "פרטי החשבון, העסק, הסלים והפניות", how: "כל עוד החשבון פעיל" },
    { what: "שורות שנקראו מחשבונית", how: `${RETENTION_DAYS} יום (הקובץ עצמו לא נשמר)` },
    { what: "כתובת IP ביומן הפעולות", how: `${RETENTION.auditIpDays} יום` },
    { what: "תוכן אימיילים שנשלחו", how: `${RETENTION.emailBodyDays} יום (רשומת השליחה: ${RETENTION.emailRecordDays} יום)` },
    { what: "קודי אימות SMS", how: `${RETENTION.phoneCodeDays} יום` },
    { what: "התעניינות במוצרים (לסטטיסטיקה)", how: `${RETENTION.demandSignalDays} יום` },
    {
      what: "מסמכי אימות של ספקים",
      how: `${RETENTION.rejectedDocumentDays} יום אחרי דחייה, ${RETENTION.expiredDocumentDays} יום אחרי שפג תוקפם`,
    },
    { what: "חשבון שנמחק", how: `${RETENTION.deletionGraceDays} יום לחרטה, ואז הפרטים האישיים נמחקים` },
  ];
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">פרטיות ושימוש במידע</h1>
        <p className="text-sm text-muted">גרסה: {LEGAL_DOCS.PRIVACY.version}</p>
      </div>
      <p role="note" className="rounded-md border border-accent bg-accent-soft px-4 py-3 text-sm">
        טיוטה: העובדות בדף הזה נכונות, והנוסח המשפטי המלא ייכתב ויאושר על ידי עורך דין לפני פתיחת השירות.
      </p>
      <Card>
        <h2 className="mb-2 font-semibold">מי אחראי על המידע ואיך פונים</h2>
        <p className="text-sm">
          {contact.controller}, {contact.address}. לשאלות, לעיון במידע, לתיקון או למחיקה:{" "}
          <a href={`mailto:${contact.email}`} className="text-accent-text underline" dir="ltr">
            {contact.email}
          </a>
          .
        </p>
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">הזכויות שלכם</h2>
        <p className="text-sm">
          בדף{" "}
          <Link href="/account/privacy" className="text-accent-text underline">
            ״המידע שלי״
          </Link>{" "}
          אפשר להוריד קובץ עם כל המידע שנשמר עליכם ועל העסק, ולמחוק את החשבון (עם {RETENTION.deletionGraceDays} יום
          לחרטה). [פירוט הזכויות לפי חוק הגנת הפרטיות — להשלמה ע״י עו״ד]
        </p>
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">איזה מידע נאסף ולמה</h2>
        <p className="text-sm">
          שם, אימייל וטלפון של המשתמשים; פרטי העסק (שם, ח.פ., עיר וכתובת); הסלים, המחירים והחשבוניות שהעליתם; פניות
          לספקים והתשובות; ויומן פעולות לאבטחה. המטרה: להשוות מחירים, להעביר פניות לספקים ולשמור על אבטחת החשבון.
          [מטרות, בסיס חוקי והאם חובה למסור את המידע — להשלמה ע״י עו״ד]
        </p>
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">למי המידע מועבר</h2>
        <p className="mb-2 text-sm">חברות שמספקות לנו שירותים טכניים, וחלקן מחוץ לישראל:</p>
        <ul className="flex list-disc flex-col gap-1 ps-5 text-sm">
          {PROCESSORS.map((p) => (
            <li key={p.name}>
              <span dir="ltr">{p.name}</span>: {p.what} ({p.where})
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm">[העברה לחו״ל והתנאים שלה — להשלמה ע״י עו״ד]</p>
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">כמה זמן שומרים</h2>
        <table className="w-full text-sm">
          <tbody>
            {retention.map((r) => (
              <tr key={r.what} className="border-t border-border first:border-0">
                <td className="py-1.5 pe-3">{r.what}</td>
                <td className="py-1.5 text-muted">{r.how}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">מה ספקים רואים</h2>
        <ul className="flex list-disc flex-col gap-1.5 ps-5 text-sm">
          <li>ספק רואה את פרטי הקשר של עסק רק אחרי שהעסק קיבל את ההצעה שלו.</li>
          <li>ספקים לא רואים מחירים של ספקים מתחרים ולא את שמותיהם.</li>
          <li>בבקשה מהספק להשוות מחיר, העסק בוחר אם להראות את המחיר שמצא או רק תקרה.</li>
        </ul>
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">התעניינות במוצרים: סטטיסטיקה מצטברת לספקים</h2>
        <p className="text-sm">
          כשעסק משווה מחירים, בונה סל מחשבונית או מחפש מוצר בצילום, נרשם שהעסק התעניין במוצר. המידע משמש רק לסטטיסטיקה
          מצטברת לספקים, בלי פרטים מזהים: ספק רואה אילו מוצרים מבוקשים באזור החלוקה שלו ב-{WINDOW_DAYS} הימים האחרונים,
          רק כשלפחות {MIN_BUSINESSES} עסקים שונים התעניינו באותו מוצר, ותמיד כטווח ולא כמספר מדויק. לא נחשפים שם העסק,
          הכמויות, המחירים או פרטים מהחשבונית. עסק שחסם ספק לא נספר אצל אותו ספק.
        </p>
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">חשבוניות</h2>
        <p className="text-sm">
          קובץ החשבונית עצמו לא נשמר. השורות שנקראו ממנו נמחקות אוטומטית אחרי {RETENTION_DAYS} יום, ואפשר למחוק אותן
          קודם בדף ״היסטוריה״. שם הספק מהחשבונית לא נחשף לספקים אחרים.
        </p>
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">אימיילים</h2>
        <p className="text-sm">
          אימיילים שיווקיים נשלחים רק למי שהסכים לקבל אותם, ובכל אימייל יש קישור להסרה. אפשר לשנות את הבחירה בכל עת בדף
          ״הגדרות התראות״.
        </p>
      </Card>
      <Card>
        <h2 className="mb-2 font-semibold">עוגיות</h2>
        <p className="text-sm">
          האתר משתמש כרגע רק בעוגיות הכרחיות: להתחברות, לאבטחת הכניסה ולשמירת הבחירה שלכם לגבי עוגיות. אין עוגיות
          סטטיסטיקה, שיווק או פרסום, ואין מעקב באתרים אחרים. עוגיות כאלה, אם יתווספו, יופעלו רק אחרי הסכמה. הפירוט המלא
          והאפשרות לשנות את הבחירה בכל עת:{" "}
          <Link href="/cookies" className="text-accent-text underline">
            מדיניות עוגיות
          </Link>
          .
        </p>
      </Card>
      <Link href="/" className="text-sm text-accent-text hover:underline">
        חזרה לדף הבית
      </Link>
    </div>
  );
}
