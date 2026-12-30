"use client";

import type { InputHTMLAttributes } from "react";
import { Input } from "./form";

const EXAMPLE = "name@business.co.il";

/** הודעה ברורה בעברית במקום הודעת הדפדפן (שמתורגמת לפעמים בצורה משובשת) */
export function emailValidityMessage(value: string, validity: Pick<ValidityState, "valueMissing" | "typeMismatch">) {
  if (validity.valueMissing) return "נא להזין כתובת אימייל.";
  if (!validity.typeMismatch) return "";
  const v = value.trim();
  if (!v.includes("@")) return `בכתובת האימייל חסר הסימן @. לדוגמה: ${EXAMPLE}`;
  if (v.endsWith("@")) return `חסר החלק שאחרי הסימן @. לדוגמה: ${EXAMPLE}`;
  if (v.startsWith("@")) return `חסר החלק שלפני הסימן @. לדוגמה: ${EXAMPLE}`;
  return `כתובת האימייל אינה תקינה. לדוגמה: ${EXAMPLE}`;
}

/** שדה אימייל עם הודעות שגיאה בעברית ודוגמה בשדה הריק */
export function EmailInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  return (
    <Input
      placeholder={EXAMPLE}
      {...props}
      type="email"
      dir="ltr"
      onInvalid={(e) => {
        const el = e.currentTarget;
        el.setCustomValidity("");
        el.setCustomValidity(emailValidityMessage(el.value, el.validity));
      }}
      onInput={(e) => e.currentTarget.setCustomValidity("")}
    />
  );
}
