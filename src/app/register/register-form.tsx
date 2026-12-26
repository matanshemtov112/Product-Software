"use client";

import { EmailInput } from "@/components/email-input";
import { ActionForm } from "@/components/action-form";
import { useActionState, useState } from "react";
import Link from "next/link";
import { Field, FormError, Input, Select, SubmitButton } from "@/components/form";
import { register } from "@/lib/auth/actions";
import { KindToggle } from "@/components/kind-toggle";
import { BotFields } from "@/components/bot-fields";
import { VOLUME_RANGES } from "@/lib/customer/volume";
import { AUTHORITY_TEXT, CONTACT_SHARING_TEXT } from "@/lib/legal/documents";

const BUSINESS_TYPES = ["מסעדה", "בית קפה", "קייטרינג", "מלון", "מאפייה", "יצרן מזון", "אחר"];

export function RegisterForm({
  regions,
  initialKind,
  stamp,
  siteKey,
}: {
  regions: { id: string; name: string }[];
  initialKind: "customer" | "supplier";
  stamp: string;
  siteKey: string | null;
}) {
  const [kind, setKind] = useState(initialKind);
  const [state, action, pending] = useActionState(register, {});

  return (
    <ActionForm action={action} className="flex flex-col gap-4">
      <KindToggle value={kind} onChange={setKind} />
      <BotFields stamp={stamp} siteKey={siteKey} />

      <Field label="שם מלא">
        <Input name="name" autoComplete="name" required />
      </Field>
      <Field label="אימייל">
        <EmailInput name="email" autoComplete="email" required />
      </Field>
      <Field label="טלפון">
        <Input name="phone" type="tel" autoComplete="tel" dir="ltr" placeholder="052-1234567" required />
      </Field>
      <Field label="סיסמה (8 תווים לפחות)">
        <Input name="password" type="password" autoComplete="new-password" dir="ltr" minLength={8} required />
      </Field>

      {kind === "customer" ? (
        <>
          <Field label="שם העסק">
            <Input name="businessName" required />
          </Field>
          <Field label="ח.פ. או מספר עוסק מורשה">
            <Input name="companyNumber" inputMode="numeric" pattern="[\d\s-]{9,11}" dir="ltr" required />
          </Field>
          <Field label="סוג העסק">
            <Select name="businessType" defaultValue={BUSINESS_TYPES[0]}>
              {BUSINESS_TYPES.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          </Field>
          <Field label="עיר">
            <Input name="city" autoComplete="address-level2" required />
          </Field>
          <Field label="כתובת העסק (לא חובה)">
            <Input name="address" autoComplete="street-address" placeholder="רחוב ומספר" />
          </Field>
          <Field label="אזור אספקה">
            <Select name="regionId" required defaultValue="">
              <option value="" disabled>
                בחירת אזור
              </option>
              {regions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="היקף רכש חודשי כולל, מכל הספקים (לא חובה)">
            <Select name="totalVolume" defaultValue="">
              <option value="">מעדיפים לא לציין כרגע</option>
              {VOLUME_RANGES.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="מה חשוב לכם?">
            <Select name="preference" defaultValue="BALANCED">
              <option value="PRICE">מחיר קודם: תמיד הזול ביותר</option>
              <option value="BALANCED">מאוזן: התמורה הכוללת הטובה ביותר</option>
              <option value="SERVICE">שירות קודם: מוכנים לשלם מעט יותר על אמינות</option>
            </Select>
          </Field>
        </>
      ) : (
        <>
          <Field label="שם החברה">
            <Input name="companyName" required />
          </Field>
          <Field label="ח.פ.">
            <Input name="companyNumber" inputMode="numeric" pattern="\d{9}" dir="ltr" required />
          </Field>
          <p className="text-sm text-muted">ספק חדש מופיע בהשוואות רק אחרי אישור של צוות הפלטפורמה.</p>
        </>
      )}

      <ConsentBoxes kind={kind} />
      <FormError message={state.error} />
      <SubmitButton pending={pending}>הרשמה</SubmitButton>
    </ActionForm>
  );
}

/** תיבות ההסכמה בהרשמה: תנאים ופרטיות (חובה), הרשאה לחייב את העסק (חובה), פרסומת (רשות, לא מסומנת מראש) */
function ConsentBoxes({ kind }: { kind: "customer" | "supplier" }) {
  const box = "mt-1 accent-accent";
  const link = "text-accent-text underline";
  return (
    <div className="flex flex-col gap-2 text-sm">
      <label className="flex items-start gap-2">
        <input type="checkbox" name="acceptTerms" required className={box} />
        <span>
          קראתי ואני מסכים/ה ל
          <Link href={kind === "supplier" ? "/terms/suppliers" : "/terms"} target="_blank" className={link}>
            {kind === "supplier" ? "הסכם הספקים" : "תנאי השימוש"}
          </Link>{" "}
          ול
          <Link href="/privacy" target="_blank" className={link}>
            מדיניות הפרטיות
          </Link>
        </span>
      </label>
      {kind === "customer" && (
        <label className="flex items-start gap-2">
          <input type="checkbox" name="contactSharing" required className={box} />
          <span>{CONTACT_SHARING_TEXT}</span>
        </label>
      )}
      <label className="flex items-start gap-2">
        <input type="checkbox" name="authority" required className={box} />
        <span>{AUTHORITY_TEXT}</span>
      </label>
      <label className="flex items-start gap-2 text-muted">
        <input type="checkbox" name="marketing" className={box} />
        <span>אשמח לקבל באימייל עדכונים ומבצעים (לא חובה, אפשר לבטל בכל עת)</span>
      </label>
    </div>
  );
}
