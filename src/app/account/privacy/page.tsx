import Link from "next/link";
import { redirect } from "next/navigation";
import { Card } from "@/components/form";
import { getSession } from "@/lib/auth/current";
import { HOME_BY_ROLE } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { deletionBlocker, deletionDate, DELETION_GRACE_DAYS } from "@/lib/privacy/account-deletion";
import { privacyContact } from "@/lib/privacy/contact";
import { cancelMyDeletion } from "./actions";
import { DeleteAccountForm } from "./delete-form";

export const metadata = { title: "המידע שלי" };

/** המידע שלי: הורדה של כל המידע, ומחיקת החשבון עם 30 יום לחרטה */
export default async function MyDataPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const user = await db.user.findUniqueOrThrow({
    where: { id: session.userId },
    select: { email: true, deletionRequestedAt: true, teamRole: true, customerId: true, supplierId: true },
  });
  const pending = user.deletionRequestedAt;
  const blocker = pending ? null : await deletionBlocker(session.userId);
  const contact = privacyContact();

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <div>
        {!pending && (
          <Link href={HOME_BY_ROLE[session.role]} className="text-sm text-accent-text">
            → חזרה
          </Link>
        )}
        <h1 className="mt-1 text-2xl font-bold">המידע שלי</h1>
        <p className="text-sm text-muted">{user.email}</p>
      </div>

      {pending && (
        <div role="alert" className="flex flex-col gap-3 rounded-md border border-danger bg-surface px-4 py-3 text-sm">
          <p>
            ביקשתם למחוק את החשבון. הוא יימחק סופית ב-
            <span className="font-medium">{deletionDate(pending).toLocaleDateString("he-IL")}</span>. עד אז אי אפשר
            להשתמש בו, ואפשר לבטל את המחיקה.
          </p>
          <form action={cancelMyDeletion}>
            <button className="rounded-full bg-accent px-4 py-1.5 font-medium text-white hover:bg-accent-strong">
              ביטול המחיקה וחזרה לחשבון
            </button>
          </form>
        </div>
      )}

      <Card title="הורדת המידע שלי">
        <p className="mb-3 text-sm">
          קובץ אחד עם כל מה שנשמר עליכם ועל העסק: פרטי החשבון, סלים, חשבוניות, פניות לספקים, התראות, האישורים לתנאים
          ויומן הפעולות שלכם.
        </p>
        <a
          href="/api/account/export"
          className="inline-block rounded-full border border-accent px-4 py-1.5 text-sm font-medium text-accent-text hover:bg-accent-soft"
        >
          הורדת הקובץ (JSON)
        </a>
      </Card>

      {!pending && (
        <Card title="מחיקת החשבון">
          <ul className="mb-3 flex list-disc flex-col gap-1.5 ps-5 text-sm">
            <li>אחרי הבקשה תנותקו מכל המכשירים. במשך {DELETION_GRACE_DAYS} יום אפשר להתחרט: נכנסים שוב ומבטלים.</li>
            <li>אחרי {DELETION_GRACE_DAYS} יום השם, האימייל, הטלפון וההגדרות שלכם נמחקים, ואי אפשר להיכנס יותר.</li>
            <li>
              אם אתם המשתמש האחרון בעסק, נמחקים גם פרטי העסק, הסלים, החשבוניות וההתראות. ספק שכבר קיבל מכם פנייה שומר
              את ההצעה עצמה, אבל במקום הפרטים שלכם יופיע ״איש קשר שנמחק״.
            </li>
            <li>מידע שחובה לשמור לפי חוק (למשל תשלומים) נשמר רק לתקופה הנדרשת.</li>
          </ul>
          {blocker ? <p className="text-sm text-danger">{blocker}</p> : <DeleteAccountForm />}
        </Card>
      )}

      <p className="text-sm text-muted">
        שאלות או בקשה לתיקון מידע: <a href={`mailto:${contact.email}`} className="text-accent-text underline" dir="ltr">{contact.email}</a>
        {" · "}
        <Link href="/privacy" className="text-accent-text underline">
          מדיניות הפרטיות
        </Link>
      </p>
    </div>
  );
}
