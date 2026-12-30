import { ConfirmForm } from "@/components/confirm-form";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";
import { PROMISE_LABEL, starRatingsEnabled } from "@/lib/ratings/flags";
import { markFeedbackSeen, moderateFeedback } from "../actions";

const TONE = {
  YES: "bg-good-soft text-good",
  PARTIAL: "bg-[#fef3c7] text-[#92400e]",
  NO: "bg-[#fdecec] text-danger",
};

/**
 * משוב של לקוחות אחרי הזמנה ראשונה: "הספק עמד במה שהבטיח?". התשובה נספרת באותות שלקוחות רואים;
 * ההערות, הכוכבים והתגיות מוצגים רק כאן ולא מתפרסמים.
 */
export default async function AdminFeedback({
  searchParams,
}: {
  searchParams: Promise<{ all?: string }>;
}) {
  await requireAdmin();
  const all = (await searchParams).all === "1";
  const [items, bySupplier] = await Promise.all([
    db.orderFeedback.findMany({
      where: all ? { deletedAt: null } : { adminSeenAt: null, deletedAt: null },
      include: {
        customer: { select: { businessName: true } },
        supplier: { select: { companyName: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    db.orderFeedback.groupBy({
      by: ["supplierId", "answer"],
      where: { hiddenAt: null, deletedAt: null },
      _count: true,
    }),
  ]);
  const names = new Map(
    (
      await db.supplier.findMany({
        where: {
          id: { in: [...new Set(bySupplier.map((r) => r.supplierId))] },
        },
        select: { id: true, companyName: true },
      })
    ).map((s) => [s.id, s.companyName]),
  );
  const summary = new Map<
    string,
    { YES: number; PARTIAL: number; NO: number }
  >();
  for (const r of bySupplier) {
    const s = summary.get(r.supplierId) ?? { YES: 0, PARTIAL: 0, NO: 0 };
    s[r.answer] += r._count;
    summary.set(r.supplierId, s);
  }
  const rows = [...summary].sort(
    (a, b) => b[1].NO + b[1].PARTIAL - (a[1].NO + a[1].PARTIAL),
  );

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">משוב מלקוחות</h1>
        <p className="text-sm text-muted">
          אחרי שספק מסמן שההזמנה הראשונה סופקה, הלקוח נשאל &quot;הספק עמד במה
          שהבטיח?&quot;. ללקוחות אחרים מוצג רק הסיכום (מ-3 תשובות). ההערות
          {starRatingsEnabled() ? ", הכוכבים והתגיות" : ""} מגיעים רק אליכם.
          {!starRatingsEnabled() &&
            " דירוג הכוכבים מוכן אבל כבוי (STAR_RATINGS=1 מפעיל אותו)."}{" "}
          כל תשובה נספרת מיד. אפשר להסתיר תשובה (היא לא נספרת, ואפשר להחזיר
          אותה) או למחוק אותה לגמרי. אי אפשר לשנות תשובה, גם לא ללקוח.
        </p>
      </div>

      {rows.length > 0 && (
        <section className="rounded-lg border border-border bg-surface p-4">
          <h2 className="mb-2 font-semibold">לפי ספק</h2>
          <table className="w-full text-sm">
            <thead className="text-xs text-muted">
              <tr>
                <th className="text-start font-normal">ספק</th>
                <th className="font-normal">כן</th>
                <th className="font-normal">חלקית</th>
                <th className="font-normal">לא</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([id, s]) => (
                <tr key={id} className="border-t border-border">
                  <td className="py-1">{names.get(id)}</td>
                  <td className="text-center">{s.YES}</td>
                  <td className="text-center">{s.PARTIAL}</td>
                  <td
                    className={`text-center ${s.NO ? "font-semibold text-danger" : ""}`}
                  >
                    {s.NO}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <nav aria-label="סינון" className="flex gap-2">
        {[
          [false, "חדשים"],
          [true, "הכול"],
        ].map(([value, label]) => (
          <Link
            key={String(label)}
            href={value ? "/admin/feedback?all=1" : "/admin/feedback"}
            aria-current={value === all ? "page" : undefined}
            className={`rounded-full border px-3 py-1 text-sm ${value === all ? "border-accent bg-accent-soft font-medium" : "border-border bg-surface"}`}
          >
            {label}
          </Link>
        ))}
      </nav>

      {items.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-5 text-sm text-muted">
          אין משוב חדש.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((f) => (
            <li
              key={f.id}
              className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4"
            >
              <p className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{f.customer.businessName}</span>{" "}
                על
                <span className="font-medium">{f.supplier.companyName}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${TONE[f.answer]}`}
                >
                  עמד במה שהבטיח: {PROMISE_LABEL[f.answer]}
                </span>
                {f.hiddenAt && (
                  <span className="rounded-full bg-background px-2 py-0.5 text-xs text-muted">
                    מוסתר, לא נספר
                  </span>
                )}
                {f.stars && (
                  <span aria-label={`${f.stars} מתוך 5`}>
                    {"★".repeat(f.stars)}
                  </span>
                )}
                <span className="text-muted">
                  {f.createdAt.toLocaleDateString("he-IL")}
                </span>
              </p>
              {f.tags.length > 0 && (
                <p className="text-xs text-muted">{f.tags.join(" · ")}</p>
              )}
              {f.note && (
                <p className="whitespace-pre-line text-sm">{f.note}</p>
              )}
              <div className="flex gap-3 text-sm">
                <Link
                  href={`/admin/audit?q=${f.inquiryId}`}
                  className="text-accent-text hover:underline"
                >
                  הפנייה ביומן
                </Link>
                <form action={markFeedbackSeen}>
                  <input type="hidden" name="feedbackId" value={f.id} />
                  <input
                    type="hidden"
                    name="seen"
                    value={f.adminSeenAt ? "0" : "1"}
                  />
                  <button className="rounded-full border border-border px-3 py-0.5">
                    {f.adminSeenAt ? "החזרה לחדשים" : "סימון שטופל"}
                  </button>
                </form>
                <form action={moderateFeedback}>
                  <input type="hidden" name="feedbackId" value={f.id} />
                  <input
                    type="hidden"
                    name="action"
                    value={f.hiddenAt ? "unhide" : "hide"}
                  />
                  <button className="rounded-full border border-border px-3 py-0.5">
                    {f.hiddenAt ? "החזרה (ייספר שוב)" : "הסתרה (לא ייספר)"}
                  </button>
                </form>
                <ConfirmForm
                  action={moderateFeedback}
                  fields={{ feedbackId: f.id, action: "delete" }}
                  confirm="למחוק את התשובה לגמרי? אי אפשר לבטל את זה, והלקוח לא יוכל לענות שוב."
                >
                  מחיקה
                </ConfirmForm>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
