"use client";

import { useActionState, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { Field, FormError, Input, Select, SubmitButton } from "@/components/form";
import { disputeLeadAction, saveLeadLimits } from "./actions";

/** תקרת פניות בחודש ושווי סל מינימלי */
export function LeadLimitsForm({ cap, minShekels }: { cap: number | null; minShekels: number | null }) {
  const [state, action, pending] = useActionState(saveLeadLimits, {});
  return (
    <ActionForm action={action} className="flex flex-col gap-3 text-sm">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="כמה פניות לכל היותר בחודש (ריק = בלי הגבלה)">
          <Input name="cap" type="number" min={0} step={1} inputMode="numeric" defaultValue={cap ?? ""} dir="ltr" />
        </Field>
        <Field label="שווי סל מינימלי לפנייה, ₪ לחודש ללא מע״מ (ריק = בלי מינימום)">
          <Input
            name="minValue"
            type="number"
            min={0}
            step={100}
            inputMode="numeric"
            defaultValue={minShekels ?? ""}
            dir="ltr"
          />
        </Field>
      </div>
      <p className="text-xs text-muted">
        כשהתקרה מתמלאת, או כשהסל קטן מהמינימום, עסקים לא יוכלו לשלוח לכם פנייה ויראו &quot;הספק לא מקבל פניות
        כרגע&quot;. פניות שלא נספרות לחיוב (לקוח קיים, כפילות) לא נספרות בתקרה.
      </p>
      <div className="flex items-center gap-3">
        <SubmitButton pending={pending}>שמירה</SubmitButton>
        {state.saved && (
          <span role="status" className="text-good">
            נשמר
          </span>
        )}
      </div>
      <FormError message={state.error} />
    </ActionForm>
  );
}

/** ערעור על פנייה: סיבה והערה */
export function DisputeForm({ leadId, reasons }: { leadId: string; reasons: [string, string][] }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(disputeLeadAction, {});
  if (state.saved) return <span className="text-xs text-muted">הערעור נשלח לבדיקה</span>;
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-xs text-accent-text hover:underline">
        ערעור על הפנייה
      </button>
    );
  return (
    <ActionForm action={action} className="flex flex-col gap-2 text-sm">
      <input type="hidden" name="leadId" value={leadId} />
      <Select name="reason" defaultValue="" required>
        <option value="" disabled>
          למה הפנייה לא צריכה להיספר?
        </option>
        {reasons.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </Select>
      <Input name="note" maxLength={500} placeholder="פרטים (לא חובה, חובה ב״אחר״)" />
      <div className="flex items-center gap-2">
        <SubmitButton pending={pending}>שליחת ערעור</SubmitButton>
        <button type="button" onClick={() => setOpen(false)} className="text-xs text-muted hover:underline">
          ביטול
        </button>
      </div>
      <FormError message={state.error} />
    </ActionForm>
  );
}
