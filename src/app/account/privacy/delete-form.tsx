"use client";

import { useActionState } from "react";
import { Field, FormError, Input } from "@/components/form";
import { deleteMyAccount } from "./actions";

/** מחיקת חשבון: מקלידים "מחיקה" ומאשרים שוב בחלון, כדי שזה לא יקרה בטעות */
export function DeleteAccountForm() {
  const [state, action, pending] = useActionState(deleteMyAccount, {});
  return (
    <form
      action={action}
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        if (!window.confirm("למחוק את החשבון? יש 30 יום לבטל, ואחר כך אי אפשר לשחזר.")) e.preventDefault();
      }}
    >
      <Field label="לאישור, הקלידו: מחיקה">
        <Input name="confirm" autoComplete="off" required />
      </Field>
      <FormError message={state.error} />
      <button
        disabled={pending}
        className="self-start rounded-full border border-danger px-4 py-1.5 text-sm font-medium text-danger hover:bg-surface disabled:opacity-60"
      >
        מחיקת החשבון
      </button>
    </form>
  );
}
