"use client";

import { EmailInput } from "@/components/email-input";
import { ActionForm } from "@/components/action-form";
import Link from "next/link";
import { useActionState, useEffect, useState, type ReactNode } from "react";
import { FormError, Input } from "@/components/form";
import { type AccountKind, KindToggle } from "@/components/kind-toggle";
import { login } from "@/lib/auth/actions";

/** שדה בעיצוב דף הכניסה: תווית כהה ושדה גבוה יותר */
function LoginField({ label, children, compact }: { label: string; children: ReactNode; compact?: boolean }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-medium">
      <span className={compact ? "sr-only" : undefined}>{label}</span>
      {children}
    </label>
  );
}

const tall = "w-full py-3! font-normal";

/**
 * טופס הכניסה. compact: הגרסה הקצרה שבדף הנחיתה (תוויות למסך קורא בלבד, בלי הקו "חדשים כאן?")
 */
export function LoginForm({ initialKind, compact = false }: { initialKind: AccountKind; compact?: boolean }) {
  const [kind, setKind] = useState(initialKind);
  const [state, action, pending] = useActionState(login, {});
  // דף הבית מחליף את המשפט שמתחת לטופס לפי הסוג שנבחר (data-kind על האזור שמסומן data-login-scope)
  useEffect(() => {
    for (const el of document.querySelectorAll("[data-login-scope]")) el.setAttribute("data-kind", kind);
  }, [kind]);
  // הקישור "לספקים" בתפריט (#suppliers) בוחר "אני ספק"
  useEffect(() => {
    const fromHash = () => {
      if (window.location.hash === "#suppliers") setKind("supplier");
    };
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, []);
  return (
    <ActionForm action={action} className={`flex flex-col ${compact ? "gap-2.5" : "gap-5"}`}>
      <KindToggle value={kind} onChange={setKind} variant="pill" />
      <LoginField label="אימייל" compact={compact}>
        <EmailInput
          name="email"
          autoComplete="email"
          required
          className={tall}
          {...(compact ? { placeholder: "אימייל" } : {})}
        />
      </LoginField>
      <LoginField label="סיסמה" compact={compact}>
        <Input
          name="password"
          type="password"
          autoComplete="current-password"
          dir="ltr"
          required
          className={`${tall} ${compact ? "placeholder:text-right" : ""}`}
          {...(compact ? { placeholder: "סיסמה" } : {})}
        />
      </LoginField>
      <FormError message={state.error} />
      {!compact && (
        <Link href="/forgot-password" className="w-fit text-sm font-medium text-accent-text hover:underline">
          שכחתי סיסמה
        </Link>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rounded-full bg-accent px-5 py-3.5 text-sm font-medium text-accent-ink disabled:opacity-60"
      >
        {pending ? "נכנסים…" : kind === "supplier" ? "כניסה לאזור הספק" : "כניסה לאזור המסעדה"}
      </button>
      {!compact && (
        <div className="flex items-center gap-3 text-xs text-muted">
          <span className="h-px flex-1 bg-border" />
          חדשים כאן?
          <span className="h-px flex-1 bg-border" />
        </div>
      )}
      <Link
        href={`/register?kind=${kind}`}
        className="rounded-full border border-border bg-surface px-5 py-3.5 text-center text-sm font-medium hover:bg-sand"
      >
        {kind === "supplier" ? "הרשמה בחינם לספק חדש" : "הרשמה בחינם לעסק חדש"}
      </Link>
      {compact ? (
        <Link href="/forgot-password" className="w-fit text-xs text-muted hover:text-foreground hover:underline">
          שכחתי סיסמה
        </Link>
      ) : (
        <p className="text-xs text-muted">🔒 החשבון מוגן. אפשר להפעיל אימות דו-שלבי בהגדרות.</p>
      )}
    </ActionForm>
  );
}
