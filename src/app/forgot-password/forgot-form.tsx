"use client";

import { EmailInput } from "@/components/email-input";
import { useActionState } from "react";
import { ActionForm } from "@/components/action-form";
import { Field, FormError, SubmitButton } from "@/components/form";
import { requestPasswordReset } from "@/lib/auth/password-actions";
import { BotFields } from "@/components/bot-fields";

export function ForgotForm({ stamp, siteKey }: { stamp: string; siteKey: string | null }) {
  const [state, action, pending] = useActionState(requestPasswordReset, {});
  if (state.done) {
    return (
      <p className="text-sm" role="status">
        אם האימייל רשום אצלנו, שלחנו אליו קישור לבחירת סיסמה חדשה. הקישור בתוקף שעה. לא הגיע? בדקו בתיקיית הספאם.
      </p>
    );
  }
  return (
    <ActionForm action={action} className="flex flex-col gap-4">
      <BotFields stamp={stamp} siteKey={siteKey} />
      <Field label="האימייל שאיתו נרשמתם">
        <EmailInput name="email" autoComplete="email" required />
      </Field>
      <FormError message={state.error} />
      <SubmitButton pending={pending}>שליחת קישור לאיפוס</SubmitButton>
    </ActionForm>
  );
}
