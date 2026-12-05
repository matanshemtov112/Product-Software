"use client";

import { EmailInput } from "@/components/email-input";
import { ActionForm } from "@/components/action-form";
import Link from "next/link";
import { useActionState, useState, type ReactNode } from "react";
import { FormError, Input } from "@/components/form";
import { type AccountKind, KindToggle } from "@/components/kind-toggle";
import { login } from "@/lib/auth/actions";

/** שדה בעיצוב דף הכניסה: תווית כהה ושדה גבוה יותר */
function LoginField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-medium">
      {label}
      {children}
    </label>
  );
}

const tall = "w-full py-3! font-normal";

export function LoginForm({ initialKind }: { initialKind: AccountKind }) {
  const [kind, setKind] = useState(initialKind);
  const [state, action, pending] = useActionState(login, {});
  return (
    <ActionForm action={action} className="flex flex-col gap-5">
      <KindToggle value={kind} onChange={setKind} variant="pill" />
      <LoginField label="אימייל">
        <EmailInput name="email" autoComplete="email" required className={tall} />
      </LoginField>
      <LoginField label="סיסמה">
        <Input name="password" type="password" autoComplete="current-password" dir="ltr" required className={tall} />
      </LoginField>
      <FormError message={state.error} />
      <Link href="/forgot-password" className="w-fit text-sm font-medium text-accent hover:underline">
        שכחתי סיסמה
      </Link>
      <button
        type="submit"
        disabled={pending}
        className="rounded-full bg-accent px-5 py-3.5 text-sm font-medium text-white disabled:opacity-60"
      >
        {pending ? "נכנסים…" : kind === "supplier" ? "כניסה לאזור הספק" : "כניסה לאזור המסעדה"}
      </button>
      <div className="flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-border" />
        חדשים כאן?
        <span className="h-px flex-1 bg-border" />
      </div>
      <Link
        href={`/register?kind=${kind}`}
        className="rounded-full border border-border bg-surface px-5 py-3.5 text-center text-sm font-medium hover:bg-sand"
      >
        {kind === "supplier" ? "הרשמה בחינם לספק חדש" : "הרשמה בחינם לעסק חדש"}
      </Link>
      <p className="text-xs text-muted">🔒 החשבון מוגן. אפשר להפעיל אימות דו-שלבי בהגדרות.</p>
    </ActionForm>
  );
}
