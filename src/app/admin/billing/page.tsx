import Link from "next/link";
import { ConfirmForm } from "@/components/confirm-form";
import { requireAdmin } from "@/lib/auth/admin";
import {
  billingActive,
  billingProvider,
  CHARGE_DAY,
  freeDays,
  graceDays,
  priceTable,
} from "@/lib/billing/lead-billing";
import { db } from "@/lib/db";
import { shekels } from "@/lib/format";
import { monthLabel } from "@/lib/leads";
import { adminCharge, pilotFreeMonth, setFreeUntil } from "./actions";

export const metadata = { title: "חיובי ספקים" };

const STATUS_LABEL = {
  PENDING: "ממתין",
  PAID: "שולם",
  FAILED: "נכשל",
  WAIVED: "בוטל",
} as const;
const BILLING_LABEL = {
  NOT_READY: "חסר נספח או כרטיס",
  OK: "תקין",
  OVERDUE: "בחוב",
} as const;

/** החיובים החודשיים של הספקים (נספח א׳) ומצב החיוב של כל ספק */
export default async function AdminBilling() {
  await requireAdmin();
  const active = billingActive();
  const table = priceTable();
  const [charges, suppliers] = await Promise.all([
    db.supplierCharge.findMany({
      orderBy: [{ month: "desc" }, { createdAt: "desc" }],
      take: 200,
      include: { supplier: { select: { companyName: true } } },
    }),
    db.supplier.findMany({
      where: { status: "APPROVED" },
      orderBy: { companyName: "asc" },
      select: {
        id: true,
        companyName: true,
        billingStatus: true,
        freeUntil: true,
        billingCard: { select: { last4: true } },
      },
    }),
  ]);
  const open = charges.filter(
    (c) => c.status === "FAILED" || c.status === "PENDING",
  );

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">חיובי ספקים</h1>
        <p className="text-sm text-muted">
          חיוב לפי פנייה, פעם בחודש ב-{CHARGE_DAY} לחודש. חיוב שלא הוסדר תוך{" "}
          {graceDays()} ימים חוסם פניות חדשות לספק.
        </p>
      </div>
      <ul className="flex flex-col gap-1 rounded-lg border border-border bg-surface p-4 text-sm">
        <li>
          מצב: <strong>{active ? "פעיל" : "כבוי"}</strong>
          {!active &&
            " (להפעלה: BILLING_ACTIVE=1 וחברת סליקה ב-BILLING_PROVIDER)"}
        </li>
        <li>חברת סליקה: {billingProvider() ?? "לא מחוברת"}</li>
        <li>
          טבלת מחירים (LEAD_PRICE_TABLE):{" "}
          {table
            ? table
                .map(
                  (t) =>
                    `${t.upToAgorot === null ? "מעל" : `עד ${shekels(t.upToAgorot)}`}: ${shekels(t.priceAgorot)}`,
                )
                .join(" · ")
            : "לא הוגדרה, ולכן פניות נשמרות בלי מחיר"}
        </li>
        <li>
          פירוט הפניות לפי ספק:{" "}
          <Link href="/admin/leads" className="text-accent-text underline">
            פניות וחיובים
          </Link>
        </li>
      </ul>

      <section className="rounded-lg border border-border bg-surface p-4">
        <h2 className="mb-2 font-semibold">חיובים פתוחים ({open.length})</h2>
        <ChargeTable charges={open} actions />
      </section>
      <section className="rounded-lg border border-border bg-surface p-4">
        <h2 className="mb-2 font-semibold">כל החיובים</h2>
        <ChargeTable charges={charges} />
      </section>
      <section className="rounded-lg border border-border bg-surface p-4">
        <h2 className="mb-2 font-semibold">מצב החיוב של הספקים</h2>
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">
            ביום שמתחילים לגבות: לפי ההסכם, ספקי הפיילוט מקבלים {freeDays()} יום
            בחינם מאותו יום.
          </span>
          <ConfirmForm
            action={pilotFreeMonth}
            fields={{}}
            confirm={`לתת לכל הספקים שכבר אושרו ${freeDays()} יום בחינם מהיום?`}
            className="text-accent-text hover:underline"
          >
            לתת לספקי הפיילוט {freeDays()} יום בחינם מהיום
          </ConfirmForm>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-muted">
              <th scope="col" className="py-1 text-start font-medium">
                ספק
              </th>
              <th scope="col" className="py-1 text-start font-medium">
                מצב
              </th>
              <th scope="col" className="py-1 text-start font-medium">
                כרטיס
              </th>
              <th scope="col" className="py-1 text-start font-medium">
                חינם עד
              </th>
            </tr>
          </thead>
          <tbody>
            {suppliers.map((s) => (
              <tr key={s.id} className="border-t border-border">
                <td className="py-1.5">{s.companyName}</td>
                <td
                  className={`py-1.5 ${s.billingStatus === "OVERDUE" ? "font-medium text-danger" : ""}`}
                >
                  {BILLING_LABEL[s.billingStatus]}
                </td>
                <td className="py-1.5" dir="ltr">
                  {s.billingCard ? `•••• ${s.billingCard.last4}` : "—"}
                </td>
                <td className="py-1.5">
                  <form
                    action={setFreeUntil}
                    className="flex items-center gap-2"
                  >
                    <input type="hidden" name="supplierId" value={s.id} />
                    <label className="sr-only" htmlFor={`free-${s.id}`}>
                      חינם עד, {s.companyName}
                    </label>
                    <input
                      id={`free-${s.id}`}
                      type="date"
                      name="freeUntil"
                      defaultValue={
                        s.freeUntil
                          ? s.freeUntil.toISOString().slice(0, 10)
                          : ""
                      }
                      className="min-h-11 rounded-md border border-border bg-background px-2"
                    />
                    <button
                      type="submit"
                      className="min-h-11 text-accent-text underline"
                    >
                      שמירה
                    </button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function ChargeTable({
  charges,
  actions = false,
}: {
  charges: {
    id: string;
    month: string;
    leadCount: number;
    totalAgorot: number;
    status: keyof typeof STATUS_LABEL;
    attempts: number;
    failureReason: string | null;
    note: string | null;
    supplier: { companyName: string };
  }[];
  actions?: boolean;
}) {
  if (charges.length === 0) return <p className="text-sm text-muted">אין.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-muted">
            <th scope="col" className="py-1 text-start font-medium">
              ספק
            </th>
            <th scope="col" className="py-1 text-start font-medium">
              חודש
            </th>
            <th scope="col" className="py-1 text-start font-medium">
              פניות
            </th>
            <th scope="col" className="py-1 text-start font-medium">
              כולל מע״מ
            </th>
            <th scope="col" className="py-1 text-start font-medium">
              מצב
            </th>
            {actions && (
              <th scope="col" className="py-1 text-start font-medium">
                פעולות
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {charges.map((c) => (
            <tr key={c.id} className="border-t border-border align-top">
              <td className="py-1.5">{c.supplier.companyName}</td>
              <td className="py-1.5">{monthLabel(c.month)}</td>
              <td className="py-1.5">{c.leadCount}</td>
              <td className="py-1.5">{shekels(c.totalAgorot)}</td>
              <td className="py-1.5">
                {STATUS_LABEL[c.status]}
                {c.attempts > 0 && (
                  <span className="text-muted"> · {c.attempts} ניסיונות</span>
                )}
                {c.failureReason && c.status === "FAILED" && (
                  <span className="block text-xs text-danger">
                    {c.failureReason}
                  </span>
                )}
                {c.note && (
                  <span className="block text-xs text-muted">{c.note}</span>
                )}
              </td>
              {actions && (
                <td className="py-1.5">
                  <div className="flex flex-wrap gap-3">
                    <form action={adminCharge}>
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="op" value="retry" />
                      <button className="text-accent-text hover:underline">
                        חיוב עכשיו
                      </button>
                    </form>
                    <ConfirmForm
                      action={adminCharge}
                      fields={{ id: c.id, op: "paid" }}
                      confirm="לסמן שהחיוב שולם בדרך אחרת?"
                      className="text-accent-text hover:underline"
                    >
                      סימון כשולם
                    </ConfirmForm>
                    <ConfirmForm
                      action={adminCharge}
                      fields={{ id: c.id, op: "waive" }}
                      confirm="לוותר על החיוב הזה? הספק לא יחויב עליו."
                    >
                      ויתור
                    </ConfirmForm>
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
