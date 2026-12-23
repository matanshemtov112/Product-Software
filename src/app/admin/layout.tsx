import { requireAdmin } from "@/lib/auth/admin";
import { kickNotificationJobs } from "@/lib/notify/jobs";
import { db } from "@/lib/db";
import { AdminSidebar } from "./sidebar";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // מנהל מערכת רואה הכול: requireAdmin בודק במסד תפקיד ADMIN ואימות דו-שלבי פעיל (כמו בכל דף ופעולה)
  await requireAdmin();
  kickNotificationJobs();
  const [suppliers, prices, products, feedback, reports, violations, documents, leadDisputes] = await Promise.all([
    db.supplier.count({ where: { status: "PENDING" } }),
    Promise.all([
      db.offerPrice.count({ where: { status: "PENDING_APPROVAL" } }),
      db.supplierOffer.count({ where: { pendingBrand: { not: null } } }),
    ]).then(([a, b]) => a + b),
    db.product.count({ where: { pendingReview: true } }),
    db.orderFeedback.count({ where: { adminSeenAt: null } }),
    db.abuseReport.count({ where: { status: "OPEN" } }),
    db.priceViolationReport.count({ where: { status: "OPEN" } }),
    db.supplierDocument.count({ where: { status: "PENDING" } }),
    db.lead.count({ where: { disputeStatus: "OPEN" } }),
  ]);
  return (
    <div className="flex flex-col gap-6 md:flex-row md:items-start">
      <aside className="rounded-lg border border-border bg-surface p-2 md:sticky md:top-4 sidebar-scroll md:max-h-[calc(100dvh-2rem)] md:overflow-y-auto md:overscroll-contain md:pe-1 md:[direction:ltr] md:[&>*]:[direction:rtl] md:border-0 md:bg-transparent md:p-0 md:shadow-none md:w-56 md:shrink-0">
        <AdminSidebar
          pending={{
            suppliers,
            prices,
            products,
            feedback,
            reports,
            violations,
            documents,
            leadDisputes,
          }}
        />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col gap-4">{children}</div>
    </div>
  );
}
