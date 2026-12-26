"use client";

import { Field, Input } from "@/components/form";

/** פרטי הקשר שהעסק מאשר לפני שליחת פנייה; הספק מקבל אותם מיד */
export interface InquiryContact {
  address: string;
  contactName: string;
  phone: string;
}

/** שדות הקשר בחלון הפנייה, ממולאים מראש מפרטי העסק וניתנים לעריכה */
export function ContactFields({ businessName, contact }: { businessName: string; contact: InquiryContact }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="שם העסק">
        <Input value={businessName} readOnly disabled aria-readonly="true" />
      </Field>
      <Field label="כתובת העסק">
        <Input name="address" defaultValue={contact.address} required minLength={3} maxLength={120} />
      </Field>
      <Field label="איש קשר">
        <Input name="contactName" defaultValue={contact.contactName} required minLength={2} maxLength={60} />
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

/** תיבת ההסכמה להעברת הפרטים לספק. לא מסומנת מראש, וחובה לשליחה */
export function ConsentCheckbox({ text }: { text: string }) {
  return (
    <label className="flex items-start gap-2 rounded-md border border-border px-3 py-2 text-sm">
      <input type="checkbox" name="consent" required className="mt-1 accent-accent" />
      <span>{text}</span>
    </label>
  );
}
