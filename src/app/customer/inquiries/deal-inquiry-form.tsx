"use client";

import { useActionState } from "react";
import { ActionForm } from "@/components/action-form";
import { Field, FormError, Input } from "@/components/form";
import { SendToSupplierButton } from "@/components/send-to-supplier";
import { sendDealInquiry } from "../actions";
import { ConsentCheckbox, ContactFields, type InquiryContact } from "./contact-fields";

export function DealInquiryFormClient({
  offerId,
  unitLabel,
  suggestedQuantity,
  deliveries,
  defaultMessage,
  businessName,
  contact,
  consentText,
}: {
  offerId: string;
  unitLabel: string;
  suggestedQuantity: string;
  deliveries: number;
  defaultMessage: string;
  businessName: string;
  /** פרטי הקשר מפרטי העסק, לעריכה לפני השליחה */
  contact: InquiryContact;
  /** נוסח ההסכמה (CONSENT_TEXT) */
  consentText: string;
}) {
  const [state, action, pending] = useActionState(sendDealInquiry, {});
  return (
    <ActionForm action={action} className="flex flex-col gap-3">
      <input type="hidden" name="offerId" value={offerId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={`כמה ${unitLabel} בכל הזמנה (לא חובה)`}>
          <Input name="quantity" type="number" step="any" min="0" defaultValue={suggestedQuantity} dir="ltr" />
        </Field>
        <Field label="הזמנות בחודש">
          <Input name="deliveries" type="number" min="1" max="31" defaultValue={deliveries} dir="ltr" />
        </Field>
      </div>
      <ContactFields businessName={businessName} contact={contact} />
      <label htmlFor="deal-notes" className="text-sm text-muted">
        הערות לספק (לא חובה)
      </label>
      <textarea
        id="deal-notes"
        name="message"
        defaultValue={defaultMessage}
        rows={4}
        maxLength={1000}
        className="rounded-md border border-border bg-surface px-3 py-2 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft"
      />
      <ConsentCheckbox text={consentText} />
      <p className="text-xs text-muted">
        הספק יקבל מיד את פרטי העסק ופרטי הקשר שלכם, את המבצע והכמות, ויחזור אליכם. שם הספק הנוכחי שלכם לא נשלח.
      </p>
      <FormError message={state.error} />
      <div>
        <SendToSupplierButton pending={pending} label="שליחת הפנייה לספק" />
      </div>
    </ActionForm>
  );
}
