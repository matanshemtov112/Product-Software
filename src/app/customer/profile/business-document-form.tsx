"use client";

import { useActionState } from "react";
import { ActionForm } from "@/components/action-form";
import { FormError, SubmitButton } from "@/components/form";
import { uploadBusinessDocument } from "../actions";

/** העלאת תעודת עוסק מורשה או תעודת התאגדות */
export function BusinessDocumentForm({ hasFile }: { hasFile: boolean }) {
  const [state, action, pending] = useActionState(uploadBusinessDocument, {});
  if ("saved" in state && state.saved) {
    return (
      <p role="status" className="text-sm text-good">
        התעודה התקבלה ועברה לבדיקה של צוות הפלטפורמה.
      </p>
    );
  }
  return (
    <ActionForm action={action} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 flex-col gap-1 text-sm">
          <span className="text-muted">קובץ PDF, JPG או PNG, עד 5MB</span>
          <input
            type="file"
            name="file"
            accept="application/pdf,image/jpeg,image/png"
            required
            aria-label="תעודת עוסק מורשה או תעודת התאגדות"
            className="max-w-full text-sm"
          />
        </label>
        <SubmitButton pending={pending}>{hasFile ? "העלאת תעודה מעודכנת" : "העלאה"}</SubmitButton>
      </div>
      <FormError message={state.error} />
    </ActionForm>
  );
}
