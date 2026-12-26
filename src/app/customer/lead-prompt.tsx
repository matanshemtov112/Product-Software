"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { LeadPrompt } from "@/lib/leads";
import { answerContactPrompt, declineInvoicePrompt } from "./lead-prompt-actions";

// לפחות 44 פיקסלים גובה, כדי שיהיה קל ללחוץ בטלפון
const BUTTON = "inline-flex min-h-11 items-center justify-center rounded-full px-5 py-2.5 text-sm font-semibold";

/**
 * חלון שקופץ על המסך אחרי פנייה לספק, באותו זמן שנשלחת ההודעה, כדי שלא ייבלע בין ההתראות:
 * "הספק יצר איתכם קשר?" (מ-48 שעות) ו"העלו את החשבונית" (מיום 7 למי שענה כן).
 * "אחר כך" סוגר אותו עד הכניסה הבאה; הוא נעלם לגמרי רק כשעונים או מעלים חשבונית.
 */
export function LeadPromptDialog({ prompt, canUpload }: { prompt: LeadPrompt; canUpload: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const laterKey = `lead-prompt-later:${prompt.kind}:${prompt.inquiryId}`;
  const [pending, setPending] = useState(false);
  const pathname = usePathname();
  // לא מקפיצים מעל דף העלאת החשבונית עצמו
  const onUploadPage = pathname.startsWith("/customer/invoices");

  useEffect(() => {
    if (onUploadPage) return;
    if (prompt.kind === "INVOICE" && !canUpload) return;
    if (sessionStorage.getItem(laterKey)) return;
    if (!dialog.current?.open) dialog.current?.showModal();
  }, [laterKey, prompt.kind, canUpload, onUploadPage]);

  const later = () => {
    sessionStorage.setItem(laterKey, "1");
    dialog.current?.close();
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby="lead-prompt-title"
      aria-describedby="lead-prompt-body"
      onCancel={later}
      className="m-auto w-[min(30rem,calc(100vw-1.5rem))] rounded-2xl border border-border bg-surface p-0 text-foreground shadow-xl backdrop:bg-ink/50"
    >
      <div className="flex flex-col gap-4 p-6">
        {prompt.kind === "CONTACT" ? (
          <>
            <div className="flex flex-col gap-1">
              <p className="text-3xl" aria-hidden>
                📞
              </p>
              <h2 id="lead-prompt-title" className="text-xl font-bold">
                {prompt.supplierName} יצר איתכם קשר?
              </h2>
              <p id="lead-prompt-body" className="text-sm text-muted">
                שלחתם פנייה לספק לפני כמה ימים. ענו בלחיצה אחת, כדי שנדע שספקים חוזרים לעסקים שפונים אליהם.
              </p>
            </div>
            <form action={answerContactPrompt} onSubmit={() => setPending(true)} className="flex flex-wrap gap-2">
              <input type="hidden" name="inquiryId" value={prompt.inquiryId} />
              <button
                name="contacted"
                value="yes"
                disabled={pending}
                className={`${BUTTON} bg-accent text-accent-ink hover:opacity-90`}
              >
                כן, הספק יצר קשר
              </button>
              <button
                name="contacted"
                value="no"
                disabled={pending}
                className={`${BUTTON} border border-border hover:bg-background`}
              >
                לא, עוד לא
              </button>
            </form>
          </>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <p className="text-3xl" aria-hidden>
                🧾
              </p>
              <h2 id="lead-prompt-title" className="text-xl font-bold">
                {prompt.title}
              </h2>
              <p id="lead-prompt-body" className="text-sm text-muted">
                {prompt.body}
              </p>
              <p className="text-sm text-muted">אפשר לצלם, או לבחור קבצים ותמונות מהמחשב או מהטלפון (גם PDF).</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/customer/invoices/new?lead=${prompt.inquiryId}`}
                onClick={() => dialog.current?.close()}
                className={`${BUTTON} bg-accent text-accent-ink hover:opacity-90`}
              >
                העלאת החשבונית
              </Link>
              <form action={declineInvoicePrompt} onSubmit={() => setPending(true)}>
                <input type="hidden" name="inquiryId" value={prompt.inquiryId} />
                <button disabled={pending} className={`${BUTTON} border border-border hover:bg-background`}>
                  לא הזמנו מהספק בסוף
                </button>
              </form>
            </div>
          </>
        )}
        <button
          type="button"
          onClick={later}
          className="-my-3 inline-flex min-h-11 items-center self-start text-sm text-muted underline hover:text-foreground"
        >
          אחר כך
        </button>
      </div>
    </dialog>
  );
}
