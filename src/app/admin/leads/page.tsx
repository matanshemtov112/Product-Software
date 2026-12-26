import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";
import { shekels } from "@/lib/format";
import {
  DISPUTE_REASONS,
  israelMonth,
  israelMonthRange,
  leadFunnel,
  monthLabel,
  notBillableLabel,
  previousMonth,
} from "@/lib/leads";
import { decideLeadDispute } from "../actions";

/** כמה חודשים אחורה אפשר לבחור */
const MONTHS = 12;

/**
 * פניות כמקור הכנסה: לכל ספק ולכל חודש, המשפך (צפיות → חלון פנייה → פנייה → פתיחה → קשר → אישור העסק),
 * כמה נספרות לחיוב ושווי הסלים. ותור הערעורים של ספקים.
 */
export default async function AdminLeads({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  await requireAdmin();
  const now = new Date();
  const thisMonth = israelMonth(now);
  const months: string[] = [];
  for (let m = thisMonth; months.length < MONTHS; m = previousMonth(m)) months.push(m);
  const asked = (await searchParams).month;
  const month = asked && months.includes(asked) ? asked : thisMonth;
  const { start, end } = israelMonthRange(month);

  const [funnel, disputes, recent] = await Promise.all([
    leadFunnel({ since: start }),
    db.lead.findMany({
      where: { disputeStatus: "OPEN" },
      include: {
        supplier: { select: { companyName: true } },
        customer: { select: { businessName: true, city: true } },
        inquiry: { select: { customerProfile: true } },
      },
      orderBy: { disputedAt: "asc" },
    }),
    db.lead.findMany({
      where: { createdAt: { gte: start, lt: end } },
      include: { supplier: { select: { companyName: true } }, customer: { select: { businessName: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);
  const rows = funnel.filter((r) => r.month === month);
  const names = new Map(
    (
      await db.supplier.findMany({
        where: { id: { in: rows.map((r) => r.supplierId) } },
        select: { id: true, companyName: true, leadMonthlyCap: true, leadMinValueAgorot: true },
      })
    ).map((s) => [s.id, s]),
  );
  const total = rows.reduce(
    (t, r) => ({
      sent: t.sent + r.sent,
      billable: t.billable + r.billable,
      value: t.value + r.billableValueAgorot,
    }),
    { sent: 0, billable: 0, value: 0 },
  );

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">פניות וחיובים</h1>
        <p className="text-sm text-muted">
          ספקים משלמים לפי פנייה מעסק, לפי שווי הסל. בתקופת הפיילוט רק סופרים: המחיר לפנייה עוד לא נקבע.
        </p>
      </div>

      <section className="rounded-lg border border-border bg-surface p-4">
        <h2 className="mb-2 font-semibold">ערעורים של ספקים {disputes.length > 0 && `(${disputes.length})`}</h2>
        {disputes.length === 0 ? (
          <p className="text-sm text-muted">אין ערעורים פתוחים.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {disputes.map((d) => {
              const profile = d.inquiry.customerProfile as { phone?: string | null; contactName?: string | null } | null;
              return (
                <li key={d.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex flex-col gap-0.5">
                    <span>
                      <strong>{d.supplier.companyName}</strong> על הפנייה של <strong>{d.customer.businessName}</strong> (
                      {d.customer.city})
                    </span>
                    <span className="text-xs text-muted">
                      פנייה מ-{d.createdAt.toLocaleDateString("he-IL")} · ערעור מ-
                      {d.disputedAt?.toLocaleDateString("he-IL")} · שווי סל {shekels(d.valueAgorot)}
                    </span>
                    <span>
                      סיבה: {DISPUTE_REASONS[d.disputeReason as keyof typeof DISPUTE_REASONS] ?? d.disputeReason}
                      {d.disputeNote && ` · ${d.disputeNote}`}
                    </span>
                    {profile?.phone && (
                      <span className="text-xs text-muted" dir="ltr">
                        {profile.contactName ?? ""} {profile.phone}
                      </span>
                    )}
                    <span className="text-xs text-muted">
                      {d.supplierContactedAt ? "הספק לחץ על פרטי הקשר" : "הספק לא לחץ על פרטי הקשר"}
                      {d.customerConfirmed === true && " · העסק אישר שהספק יצר קשר"}
                      {d.customerConfirmed === false && " · העסק אמר שהספק לא יצר קשר"}
                    </span>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <form action={decideLeadDispute}>
                      <input type="hidden" name="leadId" value={d.id} />
                      <input type="hidden" name="approve" value="1" />
                      <button className="rounded-md border border-accent px-3 py-1 text-accent-text">
                        אישור (לא לחיוב)
                      </button>
                    </form>
                    <form action={decideLeadDispute}>
                      <input type="hidden" name="leadId" value={d.id} />
                      <input type="hidden" name="approve" value="0" />
                      <button className="rounded-md border border-border px-3 py-1 text-muted">דחייה</button>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="rounded-lg border border-border bg-surface p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">לפי ספק · {monthLabel(month)}</h2>
          <nav className="flex flex-wrap gap-1 text-xs" aria-label="חודש">
            {months.map((m) => (
              <Link
                key={m}
                href={`/admin/leads?month=${m}`}
                className={`rounded-full px-2 py-0.5 ${m === month ? "bg-ink text-highlight" : "hover:bg-sand"}`}
              >
                {monthLabel(m)}
              </Link>
            ))}
          </nav>
        </div>
        <p className="mb-2 text-sm">
          {total.sent} פניות · <strong>{total.billable} לחיוב</strong> · שווי סלים לחיוב {shekels(total.value)}
        </p>
        {rows.length === 0 ? (
          <p className="text-sm text-muted">אין נתונים לחודש הזה.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted">
                <tr>
                  <th className="text-start font-normal">ספק</th>
                  <th className="font-normal">צפיות (עסקים)</th>
                  <th className="font-normal">חלון פנייה</th>
                  <th className="font-normal">נשלחו</th>
                  <th className="font-normal">לחיוב</th>
                  <th className="font-normal">שווי סלים</th>
                  <th className="font-normal">נפתחו</th>
                  <th className="font-normal">קשר</th>
                  <th className="font-normal">אישור כן / לא</th>
                  <th className="font-normal">הגבלות</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const s = names.get(r.supplierId);
                  return (
                    <tr key={r.supplierId} className="border-t border-border text-center">
                      <td className="py-1.5 text-start">
                        {s?.companyName ?? r.supplierId}
                      </td>
                      <td>{r.views}</td>
                      <td>{r.formOpened}</td>
                      <td>{r.sent}</td>
                      <td className="font-semibold">{r.billable}</td>
                      <td>{shekels(r.valueAgorot)}</td>
                      <td>{r.opened}</td>
                      <td>{r.contacted}</td>
                      <td>
                        {r.confirmedYes} / <span className={r.confirmedNo ? "text-danger" : ""}>{r.confirmedNo}</span>
                      </td>
                      <td className="text-xs text-muted">
                        {s?.leadMonthlyCap != null ? `עד ${s.leadMonthlyCap} בחודש` : ""}
                        {s?.leadMinValueAgorot != null ? ` · מינ׳ ${shekels(s.leadMinValueAgorot)}` : ""}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-lg border border-border bg-surface p-4">
        <h2 className="mb-2 font-semibold">הפניות האחרונות בחודש</h2>
        {recent.length === 0 ? (
          <p className="text-sm text-muted">אין פניות.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-xs text-muted">
              <tr>
                <th className="text-start font-normal">תאריך</th>
                <th className="text-start font-normal">עסק</th>
                <th className="text-start font-normal">ספק</th>
                <th className="font-normal">שווי</th>
                <th className="text-start font-normal">חיוב</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((l) => (
                <tr key={l.id} className="border-t border-border">
                  <td className="py-1">{l.createdAt.toLocaleDateString("he-IL")}</td>
                  <td>{l.customer.businessName}</td>
                  <td>{l.supplier.companyName}</td>
                  <td className="text-center">{shekels(l.valueAgorot)}</td>
                  <td className={l.billable ? "" : "text-muted"}>
                    {l.billable ? "לחיוב" : `לא: ${notBillableLabel(l.notBillableReason)}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
