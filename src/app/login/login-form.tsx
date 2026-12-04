"use client";

import { EmailInput } from "@/components/email-input";
import { ActionForm } from "@/components/action-form";
import Link from "next/link";
import { useActionState, useState } from "react";
import { Field, FormError, Input, SubmitButton } from "@/components/form";
import { type AccountKind, KindToggle } from "@/components/kind-toggle";
import { login } from "@/lib/auth/actions";

export function LoginForm({ initialKind }: { initialKind: AccountKind }) {
  const [kind, setKind] = useState(initialKind);
  const [state, action, pending] = useActionState(login, {});
  return (
    <ActionForm action={action} className="flex flex-col gap-4">
      <KindToggle value={kind} onChange={setKind} prefix="כניסה כ" />
      <Field label="אימייל">
        <EmailInput name="email" autoComplete="email" required />
      </Field>
      <Field label="סיסמה">
        <Input name="password" type="password" autoComplete="current-password" dir="ltr" required />
      </Field>
      <FormError message={state.error} />
      <Link href="/forgot-password" className="text-sm text-accent hover:underline">
        שכחתי סיסמה
      </Link>
      <SubmitButton pending={pending}>{kind === "supplier" ? "כניסה לאזור הספק" : "כניסה לאזור המסעדה"}</SubmitButton>
    </ActionForm>
  );
}
