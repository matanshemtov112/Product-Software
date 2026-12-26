import { Card } from "@/components/form";
import { requireRole } from "@/lib/auth/current";
import { isManager } from "@/lib/auth/team";
import { customerForUser } from "@/lib/customer/quotes";
import { CUISINES } from "@/lib/customer/templates";
import { volumeRangeFor } from "@/lib/customer/volume";
import { CuisinePicker } from "../cuisine-picker";
import { BusinessForm } from "./business-form";
import { KosherForm } from "./kosher-form";
import { CompanyNumberForm } from "./company-number-form";
import { BusinessDocumentForm } from "./business-document-form";
import { db } from "@/lib/db";
import { isCorporateNumber } from "@/lib/company-registry";
import { customerVerificationState, VERIFIED_BY_LABEL } from "@/lib/customer/business-verification";
import { LocationPicker } from "@/components/map/location-picker";
import { saveBusinessLocation } from "../actions";

export default async function CustomerProfile() {
  const session = await requireRole("CUSTOMER");
  const customer = await customerForUser(session.userId);
  const manager = await isManager(session.userId);
  const document = await db.customerDocument.findUnique({
    where: { customerId: customer.id },
    select: { id: true, fileName: true, status: true, rejectReason: true, updatedAt: true },
  });
  const verification = customerVerificationState({ verifiedAt: customer.verifiedAt, document });
  return (
    <div className="flex flex-col gap-4">
      {!manager && (
        <p className="rounded-md bg-accent-soft px-4 py-3 text-sm">
          אפשר לראות את הפרטים, אבל רק מנהל יכול לשנות אותם.
        </p>
      )}
      <div>
        <h1 className="text-2xl font-bold">פרטי העסק</h1>
        <p className="text-sm text-muted">
          {customer.businessName} · {customer.businessType} · {customer.region.name}
          {customer.companyNumber && ` · ח.פ. ${customer.companyNumber}`}
        </p>
      </div>
      {!customer.companyNumber && !customer.ownerSupplierId && (
        <Card title="ח.פ. או מספר עוסק" id="company-number">
          {manager ? <CompanyNumberForm /> : <p className="text-sm text-muted">רק מנהל העסק יכול להשלים את הח.פ.</p>}
        </Card>
      )}
      {customer.companyNumber && !customer.ownerSupplierId && (
        <Card title="אימות העסק" id="verification">
          {verification === "VERIFIED" ? (
            <p className="text-sm">
              <span className="rounded bg-good-soft px-2 py-0.5 font-medium text-good">עסק מאומת ✓</span>{" "}
              <span className="text-muted">
                {customer.verifiedBy ? VERIFIED_BY_LABEL[customer.verifiedBy] ?? "" : ""}. הספקים רואים שהעסק שלכם אמיתי.
              </span>
            </p>
          ) : (
            <div className="flex flex-col gap-3 text-sm">
              <p className="text-muted">
                עסק מאומת מקבל תג &quot;עסק מאומת ✓&quot; בפניות לספקים, וספקים חוזרים אליו מהר יותר. האימות לא חובה, ואפשר
                להמשיך להשוות ולשלוח פניות גם בלעדיו.
                {isCorporateNumber(customer.companyNumber)
                  ? " חברה בע״מ נבדקת אוטומטית מול רשם החברות. אם השם לא תאם, העלו תעודת התאגדות."
                  : " לעוסק מורשה: העלו את תעודת העוסק המורשה, וצוות הפלטפורמה יבדוק שהשם והמספר תואמים."}
              </p>
              {verification === "PENDING" && (
                <p className="rounded-md bg-accent-soft px-3 py-2">
                  התעודה {document?.fileName} ממתינה לבדיקה של צוות הפלטפורמה.
                </p>
              )}
              {verification === "REJECTED" && (
                <p className="rounded-md border border-danger px-3 py-2 text-danger">
                  התעודה נדחתה{document?.rejectReason ? `: ${document.rejectReason}` : ""}. אפשר להעלות תעודה מעודכנת.
                </p>
              )}
              {manager ? (
                <BusinessDocumentForm hasFile={Boolean(document)} />
              ) : (
                <p className="text-muted">רק מנהל העסק יכול להעלות תעודה.</p>
              )}
            </div>
          )}
        </Card>
      )}
      <Card title="כתובת והיקף רכש">
        <BusinessForm
          city={customer.city}
          address={customer.address ?? ""}
          totalVolume={volumeRangeFor(customer.totalVolumeMinAgorot)?.key ?? ""}
        />
      </Card>
      <Card title="מיקום העסק על המפה" id="location">
        <p className="mb-3 text-sm text-muted">
          {customer.locationPinned
            ? "המיקום המדויק של העסק. נציג לכם רק ספקים שאזור החלוקה שלהם כולל את הנקודה הזו."
            : `כרגע המיקום מחושב לפי העיר (${customer.city}) בלבד. סמנו את המקום המדויק כדי שנציג בדיוק את הספקים שמגיעים אליכם.`}
        </p>
        <LocationPicker
          key={`${customer.lat},${customer.lng}`}
          initial={customer.lat != null && customer.lng != null ? { lat: customer.lat, lng: customer.lng } : null}
          initialAddress={customer.address}
          action={saveBusinessLocation}
          canEdit={manager}
          hint={manager ? undefined : "רק מנהל העסק יכול לשנות את המיקום."}
        />
      </Card>
      <Card title="כשרות" id="kosher">
        <p className="mb-3 text-sm text-muted">
          באיזו כשרות העסק שלכם עובד? בהשוואות יוצגו רק מוצרים שעונים על הדרישה.
        </p>
        <KosherForm initial={customer.kosherRequired} />
      </Card>
      <Card title="סוג המסעדה">
        <p className="mb-3 text-sm text-muted">סוג המסעדה קובע את רשימת המוצרים הסטנדרטית שמוצעת בבדיקה חדשה.</p>
        <CuisinePicker cuisines={[...CUISINES]} initial={customer.cuisine} submitLabel="שמירה" />
      </Card>
    </div>
  );
}
