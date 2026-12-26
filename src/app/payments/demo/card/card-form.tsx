"use client";

import { useActionState } from "react";
import { ActionForm } from "@/components/action-form";
import { Field, FormError, Input, SubmitButton } from "@/components/form";
import { saveDemoCard } from "./actions";

export function DemoCardForm() {
  const [state, action, pending] = useActionState(saveDemoCard, {});
  return (
    <ActionForm action={action} className="flex flex-col gap-3">
      <Field label="מספר כרטיס">
        <Input
          name="cardNumber"
          inputMode="numeric"
          autoComplete="off"
          dir="ltr"
          required
          placeholder="4580 0000 0000 0000"
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="תוקף (MM/YY)">
          <Input
            name="expiry"
            inputMode="numeric"
            autoComplete="off"
            dir="ltr"
            required
            placeholder="12/28"
          />
        </Field>
        <Field label="3 ספרות בגב הכרטיס">
          <Input
            name="cvv"
            inputMode="numeric"
            autoComplete="off"
            dir="ltr"
            required
            maxLength={4}
          />
        </Field>
      </div>
      <FormError message={state.error} />
      <SubmitButton pending={pending}>
        {pending ? "שומרים…" : "שמירת הכרטיס"}
      </SubmitButton>
    </ActionForm>
  );
}
