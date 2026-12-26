import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/current";
import { HOME_BY_ROLE } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { pendingDocs } from "@/lib/legal/acceptance";
import { AUTHORITY_TEXT, LEGAL_DOCS } from "@/lib/legal/documents";
import { AcceptForm } from "./accept-form";

export const metadata = { title: "אישור תנאים" };

/** מסך אישור: לפני שממשיכים לאזור העסק או הספק, מאשרים את המסמכים שעוד לא אושרו בגרסה הנוכחית */
export default async function AcceptTermsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const user = await db.user.findUniqueOrThrow({
    where: { id: session.userId },
    select: { id: true, role: true, isManager: true },
  });
  const docs = await pendingDocs(user);
  if (docs.length === 0) redirect(HOME_BY_ROLE[session.role]);
  const items = docs.map((doc) => ({
    doc,
    label: doc === "AUTHORITY" ? AUTHORITY_TEXT : `קראתי ואני מסכים/ה ל${LEGAL_DOCS[doc].title}`,
    href: LEGAL_DOCS[doc].href,
  }));
  return (
    <div className="mx-auto flex max-w-md flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">לפני שממשיכים</h1>
        <p className="text-sm text-muted">
          כדי להשתמש במערכת צריך לאשר את התנאים. אם כבר אישרתם בעבר, הנוסח עודכן מאז.
        </p>
      </div>
      <AcceptForm items={items} />
    </div>
  );
}
