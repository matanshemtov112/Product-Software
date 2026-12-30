"use client";

import { Field, Input } from "@/components/form";

/** פרטי הקשר שהעסק מאשר לפני שליחת פנייה; הספק מקבל אותם מיד */
export interface InquiryContact {
  address: string;
  contactName: string;
  phone: string;
}

/** שדות הקשר בחלון הפנייה, ממולאים מראש מפרטי העסק וניתנים לעריכה */
export function ContactFields({
  businessName,
  contact,
}: {
  businessName: string;
  contact: InquiryContact;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="שם העסק">
        <Input value={businessName} readOnly disabled aria-readonly="true" />
      </Field>
      <Field label="כתובת העסק">
        <Input
          name="address"
          defaultValue={contact.address}
          required
          minLength={3}
          maxLength={120}
        />
      </Field>
      <Field label="איש קשר">
        <Input
          name="contactName"
          defaultValue={contact.contactName}
          required
          minLength={2}
          maxLength={60}
        />
      </Field>
      <Field label="טלפון">
        <Input
          name="phone"
          type="tel"
          defaultValue={contact.phone}
          required
          dir="ltr"
          inputMode="tel"
          autoComplete="tel"
        />
      </Field>
    </div>
  );
}

/**
 * ליד כפתור השליחה: העסק כבר הסכים בהרשמה שהפרטים עוברים לספק שהוא פונה אליו (CONTACT_SHARING),
 * ולכן אין כאן תיבת סימון. השורה מזכירה מה עובר, והשליחה היא ההסכמה לפנייה הזאת.
 */
export function ConsentNote({
  supplierName,
}: {
  supplierName?: string | null;
}) {
  return (
    <p className="rounded-md border border-border bg-background px-3 py-2 text-sm text-muted">
      שם העסק, הכתובת, איש הקשר, הטלפון, ההערות והסל יועברו{" "}
      {supplierName ? `ל${supplierName}` : "לספק שבחרתם"}.{" "}
      <span className="font-medium text-foreground">
        השליחה היא ההסכמה לפנייה הזאת.
      </span>
    </p>
  );
}
