import { requireRole } from "@/lib/auth/current";
import { requirePermission } from "@/lib/auth/permission-check";
import { INVOICE_RETENTION_DAYS } from "@/lib/invoices/retention";
import Link from "next/link";
import { invoiceReadingEnabled } from "@/lib/invoices/read";
import { InvoiceUpload } from "./invoice-upload";
import { customerForUser } from "@/lib/customer/quotes";
import { db } from "@/lib/db";

export default async function NewInvoicePage({ searchParams }: { searchParams: Promise<{ deleted?: string; lead?: string }> }) {
  const session = await requireRole("CUSTOMER");
  await requirePermission("buy", session.userId);
  const { deleted, lead: leadInquiryId } = await searchParams;
  // הגיעו מהבקשה להעלות את החשבונית של ספק שפנו אליו: החשבונית נרשמת על הפנייה, והבקשה נעלמת
  const customer = await customerForUser(session.userId);
  const lead = leadInquiryId
    ? await db.lead.findFirst({
        where: { inquiryId: leadInquiryId, customerId: customer.id },
        select: { inquiryId: true, invoiceUploadedAt: true, supplier: { select: { companyName: true } } },
      })
    : null;
  const enabled =
    invoiceReadingEnabled() || (process.env.NODE_ENV !== "production" && Boolean(process.env.INVOICE_FAKE_RESULT));
  return (
    <div className="flex flex-col gap-4">
      <div>
        <Link href="/customer/baskets/new" className="text-sm text-muted hover:text-foreground">
          → דרך אחרת להתחיל
        </Link>
        <h1 className="text-2xl font-bold">העלאת חשבונית</h1>
        <p className="text-sm text-muted">
          נקרא מהחשבונית את המוצרים, הכמויות והמחירים שאתם משלמים היום, ונשווה אותם למחירים של ספקים אחרים. לפני ההשוואה
          תוכלו לבדוק ולתקן כל שורה. הקובץ עצמו לא נשמר אצלנו, ומה שנקרא ממנו נמחק אחרי {INVOICE_RETENTION_DAYS} יום
          (הסל שתבנו נשאר).
        </p>
      </div>
      {deleted && (
        <p role="status" className="rounded-md bg-accent-soft px-4 py-3 text-sm">
          החשבונית נמחקה. לא נשאר ממנה דבר אצלנו.
        </p>
      )}
      {lead && (
        <p role="status" className="rounded-md bg-accent-soft px-4 py-3 text-sm">
          {lead.invoiceUploadedAt
            ? `כבר העליתם חשבונית של ${lead.supplier.companyName}. אפשר להעלות עוד אחת.`
            : `החשבונית של ${lead.supplier.companyName}: נבדוק בשבילכם שהמחירים תואמים להצעה שקיבלתם.`}
        </p>
      )}
      {enabled ? (
        <InvoiceUpload>{lead && <input type="hidden" name="lead" value={lead.inquiryId} />}</InvoiceUpload>
      ) : (
        <p className="rounded-lg border border-dashed border-border bg-surface p-6 text-sm text-muted">
          קריאת חשבוניות עוד לא הופעלה בשרת הזה. כדי להפעיל אותה צריך להגדיר מפתח API של Claude בהגדרות השרת. בינתיים
          אפשר{" "}
          <Link href="/customer/baskets/new?mode=manual" className="text-accent-text">
            לבנות את הרשימה בעצמכם
          </Link>
          .
        </p>
      )}
    </div>
  );
}
