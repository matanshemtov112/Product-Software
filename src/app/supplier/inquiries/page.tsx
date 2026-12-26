import { SaleMark } from "@/components/price-badge";
import { isDealSnapshot } from "@/lib/customer/deals";
import Link from "next/link";
import { requireRole } from "@/lib/auth/current";
import { db } from "@/lib/db";
import { shekels } from "@/lib/format";
import { OfferBadge } from "@/components/offer-badge";
import { inquiryStage, matchStage } from "@/lib/offer-status";
import { matchSummary, supplierFacing } from "@/lib/matches";
import { supplierForUser } from "@/lib/supplier/catalog";

export default async function SupplierInquiries() {
  const session = await requireRole("SUPPLIER");
  const supplier = await supplierForUser(session.userId);
  const inquiries = await db.negotiationRequest.findMany({
    where: { supplierId: supplier.id },
    include: {
      customer: { select: { businessName: true, businessType: true, city: true } },
      lead: { select: { supplierOpenedAt: true, billable: true, valueAgorot: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  const matches = await db.matchRequest.findMany({
    where: { supplierId: supplier.id },
    include: { customer: { select: { businessName: true, businessType: true, city: true } }, lines: true },
    orderBy: { createdAt: "desc" },
  });

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">פניות מלקוחות</h1>
        <p className="text-sm text-muted">
          עסקים שראו את המחירים שלכם בהשוואה ומבקשים שתיצרו איתם קשר. פרטי הקשר שלהם מוצגים בפנייה. שם המתחרה לא מוצג.{" "}
          <Link href="/supplier/leads" className="text-accent-text underline">
            הפניות שלי והחיובים
          </Link>
        </p>
      </div>
      {matches.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold">לקוחות שלכם שמבקשים השוואת מחיר</h2>
          <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
            {matches.map((m) => {
              const isNew = m.status === "SENT";
              const sum = matchSummary(m.lines.map((l) => supplierFacing(l, m.reveal)));
              return (
                <li key={m.id}>
                  <Link
                    href={`/supplier/matches/${m.id}`}
                    className="flex flex-col gap-1 p-4 hover:bg-background sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      {isNew && <span className="size-2 rounded-full bg-accent" aria-hidden="true" />}
                      <span className={isNew ? "font-semibold" : "font-medium"}>{m.customer.businessName}</span>
                      <OfferBadge stage={matchStage(m)} />
                    </div>
                    <div className="flex shrink-0 flex-col text-sm sm:items-end">
                      <span>
                        {m.lines.length} מוצרים · פער <strong>{shekels(sum.requestedAgorot)}</strong> בחודש
                      </span>
                      <span className="text-xs text-muted">
                        {m.customer.businessType} · {m.customer.city} · {m.createdAt.toLocaleDateString("he-IL")}
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
          <h2 className="mt-2 font-semibold">לקוחות חדשים</h2>
        </section>
      )}
      {inquiries.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-surface p-8 text-center text-sm text-muted">
          עדיין אין פניות.
        </div>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-surface">
          {inquiries.map((i) => {
            const isNew = i.status === "SENT";
            // פנייה מלקוח חדש שהספק עוד לא פתח
            const newLead = Boolean(i.lead && !i.lead.supplierOpenedAt);
            return (
              <li key={i.id}>
                <Link
                  href={`/supplier/inquiries/${i.id}`}
                  className="flex flex-col gap-1 p-4 hover:bg-background sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex items-center gap-2">
                      {isNew && <span className="size-2 rounded-full bg-accent" aria-hidden="true" />}
                      <span className={isNew ? "font-semibold" : "font-medium"}>{i.customer.businessName}</span>
                      {newLead ? (
                        <span className="rounded-full bg-accent px-2 text-xs font-medium text-accent-ink">
                          לקוח חדש · צרו קשר
                        </span>
                      ) : (
                        <OfferBadge stage={inquiryStage(i)} />
                      )}
                    </div>
                    <p className="truncate text-sm text-muted">{i.message}</p>
                  </div>
                  <div className="flex shrink-0 flex-col text-sm sm:items-end">
                    <span>
                      {isDealSnapshot(i.deal) ? (
                        <>
                          <SaleMark />
                          בעקבות מבצע: {i.deal.productName}
                        </>
                      ) : (
                        <>
                          הצעה {shekels(i.totalAgorot)} · פער{" "}
                          <strong>{i.gapAgorot ? shekels(i.gapAgorot) : "אין"}</strong>
                        </>
                      )}
                    </span>
                    <span className="text-xs text-muted">
                      {i.customer.businessType} · {i.customer.city} · {i.createdAt.toLocaleDateString("he-IL")}
                    </span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
