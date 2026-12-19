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
import { LocationPicker } from "@/components/map/location-picker";
import { saveBusinessLocation } from "../actions";

export default async function CustomerProfile() {
  const session = await requireRole("CUSTOMER");
  const customer = await customerForUser(session.userId);
  const manager = await isManager(session.userId);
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
