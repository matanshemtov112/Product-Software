import { VerifiedBadge } from "@/components/verified-badge";
import { TrustSignals } from "@/components/trust-signals";
import { anonymousFacts, minOrderText, supplierFacts, validityText } from "@/lib/customer/offer-facts";
import { supplierNamer } from "@/lib/customer/anonymity";
import { shekels } from "@/lib/format";
import { getSession } from "@/lib/auth/current";
import { deliveryFrequencyFor } from "@/lib/coverage";
import { customerForUser } from "@/lib/customer/quotes";
import { deliveryFrequencyText } from "@/lib/terms";

/**
 * מה שתלוי בלקוח המחובר: כמה פעמים בשבוע הספק מגיע אליו (במילים), והאם הוא כבר מכיר את הספק בשמו.
 * מי שאינו לקוח (למשל מנהל) רואה הכול.
 */
async function viewerFor(supplierId: string) {
  const session = await getSession();
  if (session?.role !== "CUSTOMER") return { frequency: null, known: true };
  const customer = await customerForUser(session.userId);
  const [frequency, namer] = await Promise.all([
    deliveryFrequencyFor(supplierId, customer),
    supplierNamer(customer.id),
  ]);
  return { frequency: deliveryFrequencyText(frequency), known: namer.known(supplierId) };
}

/**
 * הפרטים שמופיעים אחרי כל הצעה של המערכת: מחיר כולל, האם הספק מאומת, מינימום הזמנה,
 * אותות אמינות שנמדדו (תגובה, עמידה בהבטחות ובמחיר), עד מתי ההצעה בתוקף, כמה פעמים בשבוע הספק מגיע, הכשרות ובאיזה אזור הוא עובד.
 */
export async function OfferFacts({
  supplierId,
  supplierName,
  totalAgorot,
  lines,
}: {
  supplierId: string;
  supplierName?: string;
  totalAgorot: number;
  lines: { priceKind?: string; priceValidTo?: string | null }[];
}) {
  const [loaded, { frequency, known }] = await Promise.all([supplierFacts(supplierId), viewerFor(supplierId)]);
  // ספק שהלקוח עוד לא פנה אליו: בלי שמות אזורים ובלי הגוף המכשיר, שלא יזהו אותו לפני הפנייה
  const facts = loaded && !known ? anonymousFacts(loaded) : loaded;
  return (
    <div className="rounded-md border border-border bg-background p-2 text-xs">
      {supplierName && <p className="mb-1 text-sm font-medium text-foreground">{supplierName}</p>}
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        <dt className="text-muted">מחיר כולל</dt>
        <dd className="font-medium">{shekels(totalAgorot)} לחודש, ללא מע״מ</dd>
        <dt className="text-muted">אימות</dt>
        <dd>
          <VerifiedBadge supplierId={supplierId} />
        </dd>
        <dt className="text-muted">אמינות</dt>
        <dd>
          <TrustSignals supplierId={supplierId} />
        </dd>
        <dt className="text-muted">מינימום הזמנה</dt>
        <dd>{facts ? minOrderText(facts.minOrderAgorot) : "—"}</dd>
        <dt className="text-muted">תוקף ההצעה</dt>
        <dd>{validityText(lines)}</dd>
        <dt className="text-muted">מגיע אליכם</dt>
        <dd>{frequency ?? "הספק עוד לא ציין ימי חלוקה"}</dd>
        <dt className="text-muted">כשרות</dt>
        <dd>
          {facts?.kosherText ?? "הספק לא סימן כשרות"}
          {facts?.kosherMixed ? " (לחלק מהמוצרים כשרות אחרת)" : ""}
        </dd>
        <dt className="text-muted">אזור עבודה</dt>
        <dd>{facts?.areaText ?? "—"}</dd>
      </dl>
    </div>
  );
}
