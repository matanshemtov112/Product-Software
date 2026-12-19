import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { limitMessage } from "@/lib/rate-limit-guard";

/** מגיעים לכאן כשמנהל עבר את מגבלת פעולות הניהול (adminAction) */
export default async function AdminBusy() {
  await requireAdmin();
  return (
    <section className="rounded-lg border border-border bg-surface p-6">
      <h1 className="mb-2 text-xl font-semibold">רגע אחד</h1>
      <p className="mb-2">{limitMessage("adminActions")}</p>
      <p className="mb-4 text-sm text-muted">
        אם לא אתם ביצעתם את הפעולות האלה, החליפו סיסמה ובחרו &quot;יציאה מכל המכשירים&quot; בדף האבטחה.
      </p>
      <Link href="/admin" className="underline">
        חזרה לדף הניהול
      </Link>
    </section>
  );
}
