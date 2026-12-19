"use client";

import { useActionState } from "react";
import { ActionForm } from "@/components/action-form";
import { Field, FormError, Input, SubmitButton } from "@/components/form";
import { saveCompanyNumber } from "../actions";

export function CompanyNumberForm() {
  const [state, action, pending] = useActionState(saveCompanyNumber, {});
  if ("saved" in state && state.saved) {
    return (
      <p role="status" className="text-sm text-good">
        נשמר
      </p>
    );
  }
  return (
    <ActionForm action={action} className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        מאז שהמערכת עלתה אנחנו מבקשים מכל עסק ח.פ. או מספר עוסק, כדי לוודא שרק עסקים אמיתיים רואים את מחירי הספקים.
      </p>
      <Field label="ח.פ. או מספר עוסק מורשה">
        <Input name="companyNumber" inputMode="numeric" dir="ltr" required />
      </Field>
      <div>
        <SubmitButton pending={pending}>שמירה</SubmitButton>
      </div>
      <FormError message={state.error} />
    </ActionForm>
  );
}
