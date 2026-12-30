import { requireRole } from "@/lib/auth/current";
import { db } from "@/lib/db";
import { shekels } from "@/lib/format";
import {
  awaitingResponse,
  countsTowardStage,
  RESPONSE_DAYS,
  responseDeadline,
  VIOLATION_WINDOW_DAYS,
  windowStart,
} from "@/lib/price-violations";
import { supplierForUser } from "@/lib/supplier/catalog";
import { respondToViolation } from "./actions";

const day = (d: Date) =>
  d.toLocaleDateString("he-IL", { timeZone: "Asia/Jerusalem" });

/**
 * הדיווחים על הפרת מחיר שהתקבלו על הספק: בלי שם העסק שדיווח. לספק יש 7 ימים להגיב לכל דיווח
 * לפני שהוא נספר או שהמנהל מכריע בו.
 */
export default async function SupplierViolations() {
  const session = await requireRole("SUPPLIER");
  const supplier = await supplierForUser(session.userId);
  const now = new Date();
  const reports = await db.priceViolationReport.findMany({
    where: { supplierId: supplier.id, createdAt: { gte: windowStart(now) } },
    select: {
      id: true,
      productName: true,
      unit: true,
      shownPriceAgorot: true,
      chargedPriceAgorot: true,
      status: true,
      createdAt: true,
      supplierResponse: true,
      supplierRespondedAt: true,
    },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">דיווחים על מחיר</h1>
        <p className="text-sm text-muted">
          כאן מופיעים דיווחים של לקוחות שנגבה מהם מחיר גבוה מהמחיר שמופיע אצלכם
          במערכת, מ-{VIOLATION_WINDOW_DAYS} הימים האחרונים. שם העסק שדיווח לא
          מוצג. על כל דיווח יש לכם {RESPONSE_DAYS} ימים להגיב, למשל אם המחיר
          עודכן או אם סוכם מחיר אחר. עד שתגיבו או שיעברו {RESPONSE_DAYS} ימים,
          הדיווח לא נספר ולא נבדק. אחרי שתגיבו, צוות האתר יקרא את התגובה ויחליט
          אם הדיווח מוצדק.
        </p>
      </div>
      {reports.length === 0 ? (
        <p className="rounded-lg border border-border bg-surface p-5 text-sm text-muted">
          אין דיווחים. כל הכבוד.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {reports.map((r) => {
            const open = awaitingResponse(r, now);
            const state =
              r.status === "DISMISSED"
                ? "בוטל, לא נספר"
                : r.status === "CONFIRMED"
                  ? "נמצא מוצדק ונספר"
                  : r.supplierRespondedAt
                    ? "הגבתם, ממתין לבדיקה"
                    : open
                      ? `אפשר להגיב עד ${day(responseDeadline(r.createdAt))}`
                      : countsTowardStage(r, now)
                        ? "לא התקבלה תגובה, הדיווח נספר"
                        : "ממתין לבדיקה";
            return (
              <li
                key={r.id}
                className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4 text-sm"
              >
                <p className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong>{r.productName}</strong> · דווח ב-{day(r.createdAt)}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${open ? "bg-[#fff4c2] text-[#6b5500]" : "bg-background text-muted"}`}
                  >
                    {state}
                  </span>
                </p>
                <p>
                  לפי הלקוח: במערכת {shekels(r.shownPriceAgorot, 2)}, נגבה{" "}
                  {shekels(r.chargedPriceAgorot, 2)} ל{r.unit}
                </p>
                {r.supplierResponse && (
                  <p className="whitespace-pre-line rounded bg-background px-3 py-2 text-muted">
                    התגובה שלכם: {r.supplierResponse}
                  </p>
                )}
                {open && (
                  <form
                    action={respondToViolation}
                    className="flex flex-col gap-2"
                    data-needs="reply"
                  >
                    <input type="hidden" name="reportId" value={r.id} />
                    <label className="flex flex-col gap-1">
                      <span className="text-xs text-muted">
                        התגובה שלכם (אפשר להגיב פעם אחת)
                      </span>
                      <textarea
                        name="response"
                        required
                        maxLength={1000}
                        rows={3}
                        className="rounded-md border border-border bg-surface px-3 py-2"
                        placeholder="למשל: המחיר עודכן במערכת ב-…, או: סוכם עם הלקוח מחיר אחר בגלל…"
                      />
                    </label>
                    <button className="self-start rounded-full bg-accent px-4 py-2 font-medium text-accent-ink">
                      שליחת תגובה
                    </button>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
