"use client";

import { useActionState, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { Field, FormError, Input, SubmitButton } from "@/components/form";
import { confirmPhone, requestPhoneCode, type PhoneFormState } from "@/lib/phone/actions";

export function PhoneVerifyForms({
  savedPhone,
  codeAlreadySent,
  demoCode,
}: {
  savedPhone: string | null;
  codeAlreadySent: boolean;
  demoCode: string | null;
}) {
  const [sendState, send, sending] = useActionState<PhoneFormState, FormData>(requestPhoneCode, {});
  const [codeState, confirm, confirming] = useActionState<PhoneFormState, FormData>(confirmPhone, {});
  const [changing, setChanging] = useState(!savedPhone);
  const sent = codeAlreadySent || sendState.sent;
  const shownDemo = sendState.demoCode ?? demoCode;

  return (
    <div className="flex flex-col gap-5">
      <ActionForm action={send} className="flex flex-col gap-3">
        {changing ? (
          <Field label="מספר נייד">
            <Input
              name="phone"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              dir="ltr"
              placeholder="052-1234567"
              required
            />
          </Field>
        ) : (
          <p className="text-sm">
            המספר בחשבון: <span dir="ltr">{savedPhone}</span>{" "}
            <button type="button" className="text-accent-text hover:underline" onClick={() => setChanging(true)}>
              מספר אחר
            </button>
          </p>
        )}
        <FormError message={sendState.error} />
        <div>
          <SubmitButton pending={sending}>{sent ? "שליחת קוד חדש" : "שליחת קוד"}</SubmitButton>
        </div>
      </ActionForm>

      {sent && (
        <ActionForm action={confirm} className="flex flex-col gap-3 border-t border-border pt-4">
          {shownDemo && (
            <p role="status" className="rounded-md bg-accent-soft px-3 py-2 text-sm">
              מצב הדגמה (לא נשלח SMS אמיתי). הקוד:{" "}
              <span className="font-mono font-bold" dir="ltr">
                {shownDemo}
              </span>
            </p>
          )}
          <Field label="הקוד בן 6 הספרות שקיבלתם ב-SMS">
            <Input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9 ]{6,7}"
              maxLength={7}
              dir="ltr"
              required
              autoFocus
            />
          </Field>
          <FormError message={codeState.error} />
          <div>
            <SubmitButton pending={confirming}>אימות</SubmitButton>
          </div>
        </ActionForm>
      )}
    </div>
  );
}
