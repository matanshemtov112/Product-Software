import Link from "next/link";
import { Card } from "@/components/form";
import { ConfirmForm } from "@/components/confirm-form";
import { requireRole } from "@/lib/auth/current";
import { requirePermission } from "@/lib/auth/permission-check";
import { annexAccepted } from "@/lib/billing/charges";
import { monthLabel } from "@/lib/leads";
import {
  billingActive,
  cardExpired,
  CHARGE_DAY,
  freeUntilLabel,
  graceDays,
  inFreePeriod,
  priceTable,
} from "@/lib/billing/lead-billing";
import { cardSetupUrl } from "@/lib/billing/provider";
import { db } from "@/lib/db";
import { shekels } from "@/lib/format";
import { LEGAL_DOCS } from "@/lib/legal/documents";
import { supplierForUser } from "@/lib/supplier/catalog";
import { acceptPaymentAnnex, removeBillingCard } from "./actions";

export const metadata = { title: "חיוב ותשלום" };

const STATUS_LABEL = {
  PENDING: "ממתין לחיוב",
  PAID: "שולם",
  FAILED: "נכשל",
  WAIVED: "בוטל",
} as const;

/** חיוב לפי פנייה (נספח א׳): אישור הנספח, כרטיס האשראי, והחיובים החודשיים. מנהל בלבד */
export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{
    annex?: string;
    card?: string;
    removed?: string;
    error?: string;
  }>;
}) {
  const session = await requireRole("SUPPLIER");
  await requirePermission("manage", session.userId);
  const supplier = await supplierForUser(session.userId);
  const params = await searchParams;
  const active = billingActive();
  const [accepted, card, charges] = await Promise.all([
    annexAccepted(supplier.id),
    db.supplierCard.findUnique({ where: { supplierId: supplier.id } }),
    db.supplierCharge.findMany({
      where: { supplierId: supplier.id },
      orderBy: { month: "desc" },
      take: 24,
    }),
  ]);
  const setupUrl = cardSetupUrl();
  const table = priceTable();

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">חיוב ותשלום</h1>
        <p className="text-sm text-muted">
          התשלום הוא על כל פנייה שעסק שולח אליכם דרך האתר, לפי{" "}
          <Link
            href="/terms/suppliers#annex"
            className="text-accent-text underline"
          >
            נספח א׳ בהסכם הספקים
          </Link>
          . אין עמלה על ההזמנות עצמן.
        </p>
      </div>

      {!active && (
        <p
          role="note"
          className="rounded-md border border-border bg-accent-soft px-4 py-3 text-sm"
        >
          החיוב עוד לא פעיל: בתקופת הפיילוט אין תשלום על פניות. לפחות 30 יום
          לפני שמתחילים לגבות נשלח לכם הודעה.
        </p>
      )}
      {inFreePeriod(supplier.freeUntil) && (
        <p
          role="note"
          className="rounded-md border border-border bg-accent-soft px-4 py-3 text-sm"
        >
          החודש הראשון שלכם באתר חינם: פניות שמגיעות עד{" "}
          {freeUntilLabel(supplier.freeUntil!)} לא מחויבות.
        </p>
      )}
      {params.annex && (
        <p
          role="status"
          className="rounded-md bg-accent-soft px-4 py-3 text-sm"
        >
          אישרתם את נספח התשלום.
        </p>
      )}
      {params.card && (
        <p
          role="status"
          className="rounded-md bg-accent-soft px-4 py-3 text-sm"
        >
          הכרטיס נשמר.
        </p>
      )}
      {params.removed && (
        <p
          role="status"
          className="rounded-md bg-accent-soft px-4 py-3 text-sm"
        >
          הכרטיס הוסר.
        </p>
      )}

      <Card title="1. נספח התשלום">
        {accepted ? (
          <p className="text-sm">
            ✓ אישרתם את נספח התשלום (גרסה {LEGAL_DOCS.PAYMENT_ANNEX.version}).{" "}
            <Link
              href="/terms/suppliers#annex"
              className="text-accent-text underline"
            >
              לקריאה
            </Link>
          </p>
        ) : (
          <form
            action={acceptPaymentAnnex}
            className="flex flex-col gap-3 text-sm"
          >
            <p>
              הנספח קובע מה נחשב פנייה בתשלום, מתי אפשר לערער, כמה עולה כל פנייה
              ואיך מחייבים. יש לקרוא אותו לפני האישור.
            </p>
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                name="accept"
                required
                className="mt-1 accent-accent"
              />
              <span>
                קראתי ואני מאשר/ת את{" "}
                <Link
                  href="/terms/suppliers#annex"
                  target="_blank"
                  className="text-accent-text underline"
                >
                  נספח א׳: תשלום לפי פנייה
                </Link>
                , בשם הספק
              </span>
            </label>
            {params.error === "annex" && (
              <p role="alert" className="text-danger">
                צריך לסמן את התיבה כדי לאשר.
              </p>
            )}
            <button className="self-start rounded-full bg-accent px-5 py-2 text-sm font-semibold text-accent-ink">
              אישור הנספח
            </button>
          </form>
        )}
      </Card>

      <Card title="2. כרטיס אשראי לחיוב">
        {card ? (
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <p>
              {card.brand ?? "כרטיס"} שמסתיים ב-
              <span dir="ltr">{card.last4}</span>, בתוקף עד{" "}
              <span dir="ltr">
                {String(card.expMonth).padStart(2, "0")}/{card.expYear}
              </span>
              {cardExpired(card) && (
                <span className="ms-2 font-medium text-danger">פג תוקף</span>
              )}
            </p>
            <div className="flex items-center gap-4">
              {setupUrl && (
                <Link href={setupUrl} className="text-accent-text underline">
                  החלפת כרטיס
                </Link>
              )}
              <ConfirmForm
                action={removeBillingCard}
                fields={{}}
                confirm={
                  active
                    ? "בלי כרטיס לא תקבלו פניות חדשות. להסיר את הכרטיס?"
                    : "להסיר את הכרטיס?"
                }
              >
                הסרה
              </ConfirmForm>
            </div>
          </div>
        ) : setupUrl ? (
          <div className="flex flex-col gap-2 text-sm">
            <p>
              הכרטיס נשמר אצל חברת הסליקה. אצלנו נשמרות רק ארבע הספרות האחרונות.
            </p>
            <Link
              href={setupUrl}
              className="self-start rounded-full bg-accent px-5 py-2 text-sm font-semibold text-accent-ink"
            >
              הוספת כרטיס אשראי
            </Link>
          </div>
        ) : (
          <p className="text-sm text-muted">
            חברת הסליקה עוד לא מחוברת. אפשר יהיה להוסיף כרטיס כשהחיוב יתחיל.
          </p>
        )}
      </Card>

      <Card title="איך מחייבים">
        <ul className="flex list-disc flex-col gap-1 ps-5 text-sm">
          <li>
            החודש הראשון באתר חינם: פניות ב-30 הימים שאחרי אישור ההצטרפות לא
            מחויבות.
          </li>
          <li>
            פעם בחודש, ב-{CHARGE_DAY} לחודש, על הפניות בתשלום של החודש הקודם
            (אחרי שחלון הערעור של 7 ימים נסגר).
          </li>
          <li>
            פנייה חוזרת מאותו עסק תוך 60 יום, עסק שכבר לקוח שלכם, וערעור שהתקבל:
            לא מחויבים.
          </li>
          <li>
            חיוב שלא עבר: ננסה שוב, ואם הוא לא יוסדר תוך {graceDays()} ימים לא
            תקבלו פניות חדשות עד שיוסדר.
          </li>
          <li>על כל חיוב נשלחת חשבונית מס עם פירוט הפניות.</li>
        </ul>
        {table && (
          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className="text-muted">
                <th scope="col" className="py-1 text-start font-medium">
                  שווי סל חודשי
                </th>
                <th scope="col" className="py-1 text-start font-medium">
                  מחיר לפנייה, לפני מע״מ
                </th>
              </tr>
            </thead>
            <tbody>
              {table.map((t, i) => (
                <tr key={i} className="border-t border-border">
                  <td className="py-1">
                    {t.upToAgorot === null
                      ? `מעל ${shekels(table[i - 1]?.upToAgorot ?? 0)}`
                      : `עד ${shekels(t.upToAgorot)}`}
                  </td>
                  <td className="py-1">{shekels(t.priceAgorot)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <Card title="החיובים שלכם">
        {charges.length === 0 ? (
          <p className="text-sm text-muted">עוד אין חיובים.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-muted">
                <th scope="col" className="py-1 text-start font-medium">
                  חודש
                </th>
                <th scope="col" className="py-1 text-start font-medium">
                  פניות
                </th>
                <th scope="col" className="py-1 text-start font-medium">
                  סכום כולל מע״מ
                </th>
                <th scope="col" className="py-1 text-start font-medium">
                  מצב
                </th>
              </tr>
            </thead>
            <tbody>
              {charges.map((c) => (
                <tr key={c.id} className="border-t border-border">
                  <td className="py-1.5">{monthLabel(c.month)}</td>
                  <td className="py-1.5">{c.leadCount}</td>
                  <td className="py-1.5">{shekels(c.totalAgorot)}</td>
                  <td className="py-1.5">
                    <span
                      className={
                        c.status === "FAILED"
                          ? "font-medium text-danger"
                          : undefined
                      }
                    >
                      {STATUS_LABEL[c.status]}
                    </span>
                    {c.status === "FAILED" && c.failureReason && (
                      <span className="block text-xs text-muted">
                        {c.failureReason}
                      </span>
                    )}
                    {c.invoiceUrl?.startsWith("https://") && (
                      <a
                        href={c.invoiceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block text-xs text-accent-text underline"
                      >
                        חשבונית
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="mt-3 text-sm text-muted">
          פירוט כל פנייה בעמוד{" "}
          <Link href="/supplier/leads" className="text-accent-text underline">
            הפניות שלי
          </Link>
          .
        </p>
      </Card>
    </div>
  );
}
