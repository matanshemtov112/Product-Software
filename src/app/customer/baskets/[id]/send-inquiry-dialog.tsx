"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { ActionForm } from "@/components/action-form";
import { FormError } from "@/components/form";
import { SEND_TO_SUPPLIER_CLASS, SendToSupplierButton } from "@/components/send-to-supplier";
import { shekels } from "@/lib/format";
import { inquiryWindowOpened, sendInquiry } from "../../actions";
import { ConsentCheckbox, ContactFields, type InquiryContact } from "../../inquiries/contact-fields";

/** ספק אחד שאפשר לבחור בחלון: השם שהעסק רואה (או "ספק ג׳"), הסכום, וכמה מוצרים מהסל הוא מכסה */
export interface DialogSupplier {
  supplierId: string;
  name: string;
  totalAgorot: number;
  covered: number;
  /** ההצעה כפי שהוצגה, לזיהוי שינוי מחיר עד השליחה */
  seen: string;
  /** למה אי אפשר לשלוח לספק הזה עכשיו (פנייה פתוחה, תקרת פניות מהסל); null = אפשר */
  blocked: string | null;
}

/**
 * כפתור "שליחת פנייה לספק" בראש דף הסל: חלון עם בחירת ספק, פרטי הקשר, הערות והסכמה.
 * שולח לאותה פעולה כמו דף הפנייה המלא (sendInquiry), עם כל הבדיקות שלה.
 */
export function SendInquiryDialog({
  basketId,
  itemCount,
  suppliers,
  defaultSupplierId,
  businessName,
  contact,
  consentText,
  defaultMessage,
  loadedAt,
  verification,
}: {
  basketId: string;
  itemCount: number;
  suppliers: DialogSupplier[];
  defaultSupplierId: string | null;
  businessName: string;
  contact: InquiryContact;
  consentText: string;
  defaultMessage: string;
  loadedAt: number;
  /** עסק שעוד לא אומת: הסבר וקישור במקום הטופס */
  verification: { ok: true } | { ok: false; reason: string; href: string; linkText: string };
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opened = useRef(new Set<string>());
  const firstOpen =
    suppliers.find((s) => s.supplierId === defaultSupplierId && !s.blocked) ?? suppliers.find((s) => !s.blocked);
  const [supplierId, setSupplierId] = useState(firstOpen?.supplierId ?? "");
  const [isOpen, setIsOpen] = useState(false);
  const [state, action, pending] = useActionState(sendInquiry, {});
  const selected = suppliers.find((s) => s.supplierId === supplierId);

  // פתיחת החלון לספק נספרת במשפך שלו, פעם אחת לכל ספק
  useEffect(() => {
    if (!isOpen || !supplierId || opened.current.has(supplierId)) return;
    opened.current.add(supplierId);
    void inquiryWindowOpened(basketId, supplierId);
  }, [isOpen, supplierId, basketId]);

  if (suppliers.length === 0) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          dialog.current?.showModal();
          setIsOpen(true);
        }}
        data-needs="buy"
        className={`${SEND_TO_SUPPLIER_CLASS} px-5 py-2.5 text-base`}
      >
        <span aria-hidden>✉</span>
        שליחת פנייה לספק
      </button>
      <dialog
        ref={dialog}
        onClose={() => setIsOpen(false)}
        aria-labelledby="send-inquiry-title"
        className="m-auto w-[min(40rem,calc(100vw-1.5rem))] max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-2xl border border-border bg-surface p-0 text-foreground shadow-xl backdrop:bg-ink/50"
      >
        <div className="flex flex-col gap-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="send-inquiry-title" className="text-xl font-bold">
                שליחת פנייה לספק
              </h2>
              <p className="text-sm text-muted">הספק יקבל את הפרטים שלכם מיד ויחזור אליכם. השליחה חינם.</p>
            </div>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              aria-label="סגירה"
              className="rounded-full px-2 text-2xl leading-none text-muted hover:text-foreground"
            >
              ×
            </button>
          </div>

          {!verification.ok ? (
            <p className="text-sm">
              {verification.reason}{" "}
              <Link href={verification.href} className="text-accent-text hover:underline">
                {verification.linkText}
              </Link>
            </p>
          ) : (
            <ActionForm action={action} className="flex flex-col gap-3">
              <input type="hidden" name="basketId" value={basketId} />
              <input type="hidden" name="supplierId" value={supplierId} />
              <input type="hidden" name="seen" value={state.seen ?? selected?.seen ?? ""} />
              <input type="hidden" name="loadedAt" value={state.loadedAt ?? loadedAt} />

              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1 text-sm font-medium">לאיזה ספק לשלוח?</legend>
                {suppliers.map((s) => (
                  <label
                    key={s.supplierId}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-sm ${
                      s.supplierId === supplierId ? "border-accent bg-accent-soft" : "border-border"
                    } ${s.blocked ? "opacity-60" : "cursor-pointer"}`}
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="pick"
                        checked={s.supplierId === supplierId}
                        disabled={Boolean(s.blocked)}
                        onChange={() => setSupplierId(s.supplierId)}
                        className="accent-accent"
                      />
                      <span>
                        <span className="font-medium">{s.name}</span>
                        {s.supplierId === defaultSupplierId && !s.blocked && (
                          <span className="ms-2 rounded-full bg-[#ffd400] px-2 py-0.5 text-xs text-black">מומלץ</span>
                        )}
                        <span className="block text-xs text-muted">
                          {s.blocked ?? `${s.covered} מתוך ${itemCount} מוצרים בסל`}
                        </span>
                      </span>
                    </span>
                    <span className="text-end">
                      <span className="block font-bold">{shekels(s.totalAgorot)}</span>
                      <span className="block text-xs text-muted">לחודש, ללא מע״מ</span>
                    </span>
                  </label>
                ))}
              </fieldset>

              {selected && !selected.blocked ? (
                <>
                  <ContactFields businessName={businessName} contact={contact} />
                  <label htmlFor="dialog-notes" className="text-sm text-muted">
                    הערות לספק (לא חובה)
                  </label>
                  <textarea
                    id="dialog-notes"
                    name="message"
                    defaultValue={defaultMessage}
                    rows={3}
                    maxLength={1000}
                    className="rounded-md border border-border bg-surface px-3 py-2 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent-soft"
                  />
                  <ConsentCheckbox text={consentText} />
                  <FormError message={state.error} />
                  {state.changes && (
                    <ul
                      role="alert"
                      className="flex flex-col gap-1 rounded-md border border-danger bg-danger/5 px-3 py-2 text-sm"
                    >
                      {state.changes.map((c) => (
                        <li key={c}>{c}</li>
                      ))}
                    </ul>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <SendToSupplierButton pending={pending} label="שליחת הפנייה" />
                    <Link
                      href={`/customer/baskets/${basketId}/inquiry/${supplierId}`}
                      className="text-sm text-accent-text hover:underline"
                    >
                      לפרטים המלאים על ההצעה
                    </Link>
                  </div>
                </>
              ) : (
                <p className="text-sm text-muted">אין כרגע ספק שאפשר לשלוח אליו פנייה מהסל הזה.</p>
              )}
            </ActionForm>
          )}
        </div>
      </dialog>
    </>
  );
}
