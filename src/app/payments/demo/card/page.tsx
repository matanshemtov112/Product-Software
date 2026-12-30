import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "@/components/form";
import { requireRole } from "@/lib/auth/current";
import { requirePermission } from "@/lib/auth/permission-check";
import { billingProvider } from "@/lib/billing/lead-billing";
import {
  DEMO_DECLINED_ON_CHARGE,
  DEMO_DECLINED_ON_SAVE,
} from "@/lib/billing/provider";
import { DemoCardForm } from "./card-form";

export const metadata = {
  title: "הוספת כרטיס אשראי",
  robots: { index: false },
};

/** דף לדוגמה במקום הדף המאובטח של חברת הסליקה, עד שתחובר חברה אמיתית: שמירת כרטיס לחיוב החודשי של ספק */
export default async function DemoCardPage() {
  if (billingProvider() !== "demo") notFound();
  const session = await requireRole("SUPPLIER");
  await requirePermission("manage", session.userId);
  return (
    <div className="mx-auto flex max-w-md flex-col gap-4 py-6">
      <p
        role="note"
        className="rounded-md border border-[#e0b400] bg-[#fff8db] px-3 py-2 text-sm text-black"
      >
        מצב הדגמה: זה לא דף תשלום אמיתי ולא מתבצע חיוב. אחרי שתחובר חברת סליקה,
        הכרטיס יוזן בדף המאובטח שלה.
      </p>
      <h1 className="text-2xl font-bold">כרטיס אשראי לחיוב החודשי</h1>
      <Card>
        <DemoCardForm />
        <p className="mt-2 text-xs text-muted">
          בהדגמה: 4111 1111 1111 1111 מאושר. כרטיס שמסתיים ב-
          {DEMO_DECLINED_ON_SAVE} נדחה, וכרטיס שמסתיים ב-
          {DEMO_DECLINED_ON_CHARGE} נשמר אבל החיוב שלו נכשל.
        </p>
      </Card>
      <Link
        href="/supplier/billing"
        className="text-sm text-muted hover:text-foreground"
      >
        → חזרה בלי לשמור
      </Link>
    </div>
  );
}
