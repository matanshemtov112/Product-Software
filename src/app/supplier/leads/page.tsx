import Link from "next/link";
import { Card } from "@/components/form";
import { Needs } from "@/components/needs";
import { requireRole } from "@/lib/auth/current";
import { db } from "@/lib/db";
import { shekels } from "@/lib/format";
import {
  billableLeadsThisMonth,
  canDispute,
  DISPUTE_DAYS,
  DISPUTE_REASONS,
  DISPUTE_STATUS_LABEL,
  DUPLICATE_DAYS,
  israelMonth,
  israelMonthRange,
  leadFunnel,
  monthLabel,
  notBillableLabel,
  previousMonth,
} from "@/lib/leads";
import { supplierForUser } from "@/lib/supplier/catalog";
import { DisputeForm, LeadLimitsForm } from "./forms";

/** כמה חודשים אחורה מוצגים */
const MONTHS = 6;

/** הפניות שהספק קיבל, מה נספר לחיוב ולמה, המשפך, ערעורים והגבלות */
export default async function SupplierLeads() {
  const session = await requireRole("SUPPLIER");
  const supplier = await supplierForUser(session.userId);
  const now = new Date();
  const thisMonth = israelMonth(now);
  let first = thisMonth;
  for (let i = 1; i < MONTHS; i++) first = previousMonth(first);
  const since = israelMonthRange(first).start;

  const [funnel, leads, usedThisMonth] = await Promise.all([
    leadFunnel({ since, supplierId: supplier.id }),
    db.lead.findMany({
      where: { supplierId: supplier.id, createdAt: { gte: since } },
      include: { customer: { select: { businessName: true, city: true, verifiedAt: true } } },
      orderBy: { createdAt: "desc" },
    }),
    billableLeadsThisMonth(supplier.id, now),
  ]);
  const byMonth = new Map(funnel.map((r) => [r.month, r]));
  const months: string[] = [];
  for (let m = thisMonth; months.length < MONTHS; m = previousMonth(m)) months.push(m);
  const reasons = Object.entries(DISPUTE_REASONS) as [string, string][];
  const current = byMonth.get(thisMonth);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">הפניות שלי והחיובים</h1>
        <p className="text-sm text-muted">
          כל פנייה של עסק חדש היא לקוח פוטנציאלי שמחכה שתיצרו איתו קשר. התשלום הוא לפי פנייה, לפי שווי הסל.
        </p>
      </div>

      <p className="rounded-md border border-accent bg-accent-soft px-4 py-3 text-sm">
        <strong>החיוב לכל פנייה ייקבע בהמשך — בתקופת הפיילוט אין חיוב.</strong> כאן אפשר לראות כבר עכשיו אילו פניות
        היו נספרות.
      </p>

      <div className="grid gap-3 sm:grid-cols-4">
        {[
          ["פניות החודש", String(current?.sent ?? 0)],
          ["נספרות לחיוב", String(current?.billable ?? 0)],
          ["שווי הסלים החודש", shekels(current?.valueAgorot ?? 0)],
          ["יצרתם קשר", String(current?.contacted ?? 0)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg border border-border bg-surface p-4">
            <p className="text-sm text-muted">{label}</p>
            <p className="text-2xl font-bold">{value}</p>
          </div>
        ))}
      </div>

      <Card title="לפי חודש">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs text-muted">
              <tr>
                <th className="text-start font-normal">חודש</th>
                <th className="font-normal">הופעתם בהשוואות</th>
                <th className="font-normal">פתחו חלון פנייה</th>
                <th className="font-normal">שלחו פנייה</th>
                <th className="font-normal">נספרות לחיוב</th>
                <th className="font-normal">שווי סלים</th>
                <th className="font-normal">פתחתם</th>
                <th className="font-normal">יצרתם קשר</th>
                <th className="font-normal">העסק אישר קשר</th>
              </tr>
            </thead>
            <tbody>
              {months.map((m) => {
                const r = byMonth.get(m);
                return (
                  <tr key={m} className="border-t border-border text-center">
                    <td className="py-1.5 text-start">{monthLabel(m)}</td>
                    <td>{r?.views ?? 0}</td>
                    <td>{r?.formOpened ?? 0}</td>
                    <td>{r?.sent ?? 0}</td>
                    <td className="font-semibold">{r?.billable ?? 0}</td>
                    <td>{shekels(r?.valueAgorot ?? 0)}</td>
                    <td>{r?.opened ?? 0}</td>
                    <td>{r?.contacted ?? 0}</td>
                    <td>
                      {r?.confirmedYes ?? 0}
                      {r?.confirmedNo ? <span className="text-muted"> · לא: {r.confirmedNo}</span> : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted">
          &quot;הופעתם בהשוואות&quot;: מספר העסקים שראו את המחירים שלכם. &quot;יצרתם קשר&quot;: לחצתם על הטלפון, הוואטסאפ או
          האימייל של העסק בפנייה.
        </p>
      </Card>

      <Card title="הפניות">
        {leads.length === 0 ? (
          <p className="text-sm text-muted">עדיין אין פניות בחודשים האחרונים.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {leads.map((l) => (
              <li key={l.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <Link href={`/supplier/inquiries/${l.inquiryId}`} className="font-medium hover:underline">
                    {l.customer.businessName}
                    {l.customer.verifiedAt && <span className="ms-1 text-xs text-good">מאומת ✓</span>}
                  </Link>
                  <span className="text-xs text-muted">
                    {l.customer.city} · {l.createdAt.toLocaleDateString("he-IL")} · שווי סל {shekels(l.valueAgorot)} לחודש
                  </span>
                  <span className="text-xs text-muted">
                    {l.supplierOpenedAt ? "פתחתם" : "עוד לא פתחתם"}
                    {" · "}
                    {l.supplierContactedAt ? "יצרתם קשר" : "עוד לא יצרתם קשר"}
                    {l.customerConfirmed === true && " · העסק אישר שיצרתם קשר"}
                    {l.customerConfirmed === false && " · העסק אמר שלא יצרתם קשר"}
                  </span>
                </div>
                <div className="flex shrink-0 flex-col gap-1 sm:items-end">
                  {l.billable ? (
                    <span className="rounded-full bg-accent-soft px-2 text-xs font-medium">נספרת לחיוב</span>
                  ) : (
                    <span className="rounded-full bg-background px-2 text-xs text-muted">
                      לא נספרת: {notBillableLabel(l.notBillableReason)}
                    </span>
                  )}
                  {l.disputeStatus ? (
                    <span className="text-xs text-muted">
                      ערעור: {DISPUTE_STATUS_LABEL[l.disputeStatus]}
                      {l.disputeReason && ` (${DISPUTE_REASONS[l.disputeReason as keyof typeof DISPUTE_REASONS] ?? l.disputeReason})`}
                    </span>
                  ) : (
                    canDispute(l, now) && (
                      <Needs p="reply">
                        <DisputeForm leadId={l.id} reasons={reasons} />
                      </Needs>
                    )
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-muted">
          לא נספרות לחיוב: פנייה מעסק שכבר עובד איתכם, ופנייה חוזרת מאותו עסק בתוך {DUPLICATE_DAYS} יום. אפשר לערער על
          פנייה בתוך {DISPUTE_DAYS} ימים (למשל מספר שגוי או עסק לא אמיתי), וצוות הפלטפורמה יבדוק.
        </p>
      </Card>

      <Card title="כמה פניות לקבל">
        <p className="mb-3 text-sm text-muted">
          החודש קיבלתם {usedThisMonth} פניות שנספרות לחיוב
          {supplier.leadMonthlyCap !== null ? ` מתוך ${supplier.leadMonthlyCap} שהגדרתם` : ""}.
        </p>
        <Needs p="manage" note="רק מנהל יכול לשנות את ההגבלות">
          <LeadLimitsForm
            cap={supplier.leadMonthlyCap}
            minShekels={supplier.leadMinValueAgorot !== null ? supplier.leadMinValueAgorot / 100 : null}
          />
        </Needs>
      </Card>
    </div>
  );
}
