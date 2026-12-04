"use client";

import { useActionState } from "react";
import { ActionForm } from "@/components/action-form";
import { Field, FormError, Input, SubmitButton } from "@/components/form";
import { type PhoneLoginState, sendLoginCode, verifyLoginCode } from "@/lib/auth/phone-login-actions";

export function PhoneLoginForm() {
  const [sent, send, sending] = useActionState(sendLoginCode, {} as PhoneLoginState);
  const [checked, verify, verifying] = useActionState(verifyLoginCode, {} as PhoneLoginState);
  const phone = checked.phone ?? sent.phone;
  const masked = checked.masked ?? sent.masked;

  if (!phone) {
    return (
      <ActionForm action={send} className="flex flex-col gap-4">
        <Field label="מספר נייד">
          <Input name="phone" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" placeholder="052-1234567" required />
        </Field>
        <FormError message={sent.error} />
        <SubmitButton pending={sending}>שליחת קוד</SubmitButton>
      </ActionForm>
    );
  }
  return (
    <ActionForm action={verify} className="flex flex-col gap-4">
      <p role="status" className="text-sm">
        אם המספר {masked} רשום ומאומת אצלנו, נשלח אליו עכשיו קוד בן 6 ספרות.
      </p>
      <input type="hidden" name="phone" value={phone} />
      <Field label="הקוד מההודעה">
        <Input name="code" inputMode="numeric" autoComplete="one-time-code" dir="ltr" maxLength={6} required />
      </Field>
      <FormError message={checked.error} />
      <SubmitButton pending={verifying}>כניסה</SubmitButton>
    </ActionForm>
  );
}
