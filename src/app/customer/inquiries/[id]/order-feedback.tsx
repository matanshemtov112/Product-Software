"use client";

import { useActionState, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { FormError, SubmitButton } from "@/components/form";
import { sendOrderFeedback } from "@/app/customer/feedback/actions";

const ANSWERS = [
  ["YES", "כן"],
  ["PARTIAL", "חלקית"],
  ["NO", "לא"],
] as const;

/** שאלה אחת אחרי ההזמנה הראשונה. stars/tags מוצגים רק כשהשלב השלישי דולק */
export function OrderFeedbackForm({
  inquiryId,
  supplierName,
  tags,
}: {
  inquiryId: string;
  supplierName: string;
  /** null: דירוג הכוכבים כבוי */
  tags: readonly string[] | null;
}) {
  const [state, action, pending] = useActionState(sendOrderFeedback, {});
  const [answer, setAnswer] = useState("");
  const [stars, setStars] = useState(0);

  if (state.sent) {
    return (
      <p
        role="status"
        className="rounded-md bg-good-soft px-4 py-3 text-sm text-good"
      >
        תודה! התשובה נשמרה ותעזור לעסקים אחרים לבחור ספק.
      </p>
    );
  }
  return (
    <ActionForm action={action} className="flex flex-col gap-3">
      <input type="hidden" name="inquiryId" value={inquiryId} />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-medium">
          {supplierName} עמדו במה שהבטיחו?
        </legend>
        <div className="flex flex-wrap gap-2">
          {ANSWERS.map(([value, label]) => (
            <label
              key={value}
              className={`cursor-pointer rounded-full border px-5 py-2 text-sm ${
                answer === value
                  ? "border-accent bg-accent text-white"
                  : "border-border bg-surface hover:border-accent"
              }`}
            >
              <input
                type="radio"
                name="answer"
                value={value}
                required
                className="sr-only"
                onChange={() => setAnswer(value)}
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      {tags && (
        <>
          <fieldset className="flex flex-col gap-1">
            <legend className="mb-1 text-sm text-muted">דירוג (לא חובה)</legend>
            <div className="flex gap-1" dir="ltr">
              {[1, 2, 3, 4, 5].map((n) => (
                <label
                  key={n}
                  className="cursor-pointer text-2xl leading-none"
                  aria-label={`${n} מתוך 5`}
                >
                  <input
                    type="radio"
                    name="stars"
                    value={n}
                    className="sr-only"
                    onChange={() => setStars(n)}
                  />
                  <span
                    className={n <= stars ? "text-[#f2a50c]" : "text-border"}
                  >
                    ★
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="flex flex-wrap gap-2">
            <legend className="mb-1 text-sm text-muted">
              מה בלט? (לא חובה)
            </legend>
            {tags.map((t) => (
              <label
                key={t}
                className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-sm"
              >
                <input type="checkbox" name="tags" value={t} />
                {t}
              </label>
            ))}
          </fieldset>
        </>
      )}

      <label className="flex flex-col gap-1 text-sm">
        <span className="text-muted">
          הערה קצרה (לא חובה). מגיעה רק לצוות הפלטפורמה, לא לספק ולא לעסקים
          אחרים
        </span>
        <textarea
          name="note"
          maxLength={500}
          rows={2}
          className="rounded-md border border-border bg-surface px-3 py-2 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft"
        />
      </label>
      <FormError message={state.error} />
      <div>
        <SubmitButton pending={pending}>שליחה</SubmitButton>
      </div>
    </ActionForm>
  );
}
