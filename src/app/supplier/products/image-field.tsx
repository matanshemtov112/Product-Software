"use client";

import { userMessage } from "@/lib/user-message";
import { useEffect, useRef, useState } from "react";
import { downscaleImage } from "@/lib/images/downscale";
import type { ImageSuggestion } from "@/lib/images/suggest";

type Search = { state: "idle" | "loading" | "done"; items: ImageSuggestion[]; message?: string };

/**
 * שדה תמונה בטופס המוצר. התמונה מוקטנת בדפדפן ונשלחת יחד עם הטופס בשדה "image".
 * ספק שאינו יצרן יכול גם לחפש תמונה במאגרים פתוחים ברשת; הבחירה נשלחת בשדה "imageSuggestion"
 * והשרת מוריד אותה בשמירה. לא מוצגות אף פעם תמונות של ספקים אחרים.
 */
export function ImageField({
  currentSrc,
  currentCredit,
  allowSuggestions,
}: {
  currentSrc: string | null;
  currentCredit?: string | null;
  allowSuggestions?: boolean;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const payload = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState<Search>({ state: "idle", items: [] });
  const [chosen, setChosen] = useState<ImageSuggestion | null>(null);
  // תשובת הספק לשאלה על מסך הכניסה, לתמונה החדשה שבחר. null = עוד לא נשאל
  const [consent, setConsent] = useState<boolean | null>(null);
  const [asking, setAsking] = useState<{ submitter: HTMLElement | null } | null>(null);

  // לחיצה על שמירה עם תמונה חדשה: קודם שואלים אם מותר להציג אותה במסך הכניסה, ורק אז שולחים
  useEffect(() => {
    const form = root.current?.closest("form");
    if (!form || !preview || consent !== null) return;
    const onSubmit = (e: SubmitEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      setAsking({ submitter: e.submitter });
    };
    form.addEventListener("submit", onSubmit, true);
    return () => form.removeEventListener("submit", onSubmit, true);
  }, [preview, consent]);

  // אחרי התשובה: השדה הנסתר מתעדכן ברינדור הבא, ואז שולחים את הטופס עם אותו כפתור
  const [resubmit, setResubmit] = useState<HTMLElement | null | undefined>(undefined);
  useEffect(() => {
    if (resubmit === undefined) return;
    const form = root.current?.closest("form");
    setResubmit(undefined);
    if (!form) return;
    const btn = resubmit && form.contains(resubmit) ? resubmit : undefined;
    form.requestSubmit(btn as HTMLButtonElement | undefined);
  }, [resubmit]);

  const answer = (yes: boolean) => {
    setConsent(yes);
    setResubmit(asking?.submitter ?? null);
    setAsking(null);
  };

  const findImages = async () => {
    const form = root.current?.closest("form");
    const field = (n: string) => (form?.elements.namedItem(n) as HTMLInputElement | null)?.value?.trim() ?? "";
    const name = field("productName");
    const barcode = field("barcode");
    if (name.length < 2 && !barcode) {
      setSearch({ state: "done", items: [], message: "כתבו קודם את שם המוצר (או ברקוד), ואז חפשו." });
      return;
    }
    setSearch({ state: "loading", items: [] });
    try {
      const res = await fetch(`/api/supplier/image-suggestions?${new URLSearchParams({ name, barcode })}`);
      const body = (await res.json()) as { suggestions?: ImageSuggestion[]; error?: string; manufacturer?: boolean };
      const items = body.suggestions ?? [];
      setSearch({
        state: "done",
        items,
        message:
          body.error ??
          (body.manufacturer
            ? "אתם רשומים כיצרן, לכן העלו את התמונות שלכם."
            : items.length
              ? undefined
              : "לא מצאנו תמונה מתאימה במאגרים הפתוחים. אפשר לנסות שם קצר יותר או להעלות תמונה משלכם."),
      });
    } catch {
      setSearch({ state: "done", items: [], message: "החיפוש לא הצליח כרגע. נסו שוב בעוד רגע." });
    }
  };

  const choose = (s: ImageSuggestion) => {
    setChosen(s);
    setPreview(null);
    if (payload.current) payload.current.value = "";
  };

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  const onFile = async (file: File | undefined) => {
    if (!file || !payload.current) return;
    setError(null);
    setBusy(true);
    try {
      const small = await downscaleImage(file);
      const files = new DataTransfer();
      files.items.add(small);
      payload.current.files = files.files;
      setPreview(URL.createObjectURL(small));
      setConsent(null);
      setChosen(null);
    } catch (e) {
      setError(userMessage(e, "לא הצלחנו לעבד את התמונה"));
    } finally {
      setBusy(false);
    }
  };

  const shown = preview ?? chosen?.url ?? currentSrc;
  const credit = preview ? null : chosen ? chosen.credit : currentCredit;
  return (
    <div ref={root} className="flex flex-col gap-3">
      <div className="flex items-center gap-4">
        <div className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-md border border-dashed border-border bg-background text-xs text-muted">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {shown ? <img src={shown} alt="תמונת המוצר" className="size-full object-cover" /> : "אין תמונה"}
        </div>
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => picker.current?.click()}
            disabled={busy}
            className="self-start rounded-md border border-border bg-surface px-3 py-1.5 text-sm hover:bg-background"
          >
            {busy ? "מעבד…" : shown ? "החלפת תמונה" : "בחירת תמונה"}
          </button>
          <p className="text-xs text-muted">JPG, PNG או WEBP. תמונה גדולה תוקטן אוטומטית.</p>
          {credit && <p className="text-xs text-muted">קרדיט: {credit}</p>}
          {error && (
            <p role="alert" className="text-xs text-danger">
              {error}
            </p>
          )}
        </div>
        <input
          ref={picker}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/*"
          className="hidden"
          onChange={(e) => onFile(e.target.files?.[0])}
        />
        <input ref={payload} type="file" name="image" className="hidden" tabIndex={-1} aria-hidden="true" />
      </div>
      <input type="hidden" name="landingConsent" value={consent === true ? "1" : ""} />
      {asking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="landing-consent-title"
            className="flex w-full max-w-md flex-col gap-3 rounded-2xl bg-surface p-5 shadow-xl"
          >
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {preview && <img src={preview} alt="" className="size-16 shrink-0 rounded-md border border-border object-contain" />}
              <p id="landing-consent-title" className="font-semibold">
                מאשרים שנציג את התמונה גם במסך הכניסה של האתר?
              </p>
            </div>
            <p className="text-sm text-muted">
              בפס המוצרים שבמסך הכניסה, בלי שם הספק ובלי מחיר. אפשר לבטל את האישור בכל רגע בעמוד המוצר.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => answer(true)}
                className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-ink hover:bg-accent-strong"
              >
                כן, מאשרים
              </button>
              <button
                type="button"
                onClick={() => answer(false)}
                className="rounded-full border border-border px-4 py-2 text-sm hover:bg-background"
              >
                לא, רק למוצר
              </button>
              <button type="button" onClick={() => setAsking(null)} className="px-2 text-sm text-muted underline">
                חזרה לטופס
              </button>
            </div>
          </div>
        </div>
      )}
      {allowSuggestions && (
        <div className="flex flex-col gap-2 rounded-md border border-border bg-background p-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={findImages}
              disabled={search.state === "loading"}
              className="rounded-full border border-border bg-surface px-3 py-1.5 text-sm hover:bg-background"
            >
              {search.state === "loading" ? "מחפש…" : "אין לכם תמונה? חיפוש במאגרים פתוחים ברשת"}
            </button>
            <p className="text-xs text-muted">
              רק תמונות ברישיון חופשי מוויקישיתוף ו-Open Food Facts. לעולם לא תמונות של ספקים אחרים.
            </p>
          </div>
          {search.message && (
            <p role="status" className="text-sm text-muted">
              {search.message}
            </p>
          )}
          {search.items.length > 0 && (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="תמונות מוצעות">
              {search.items.map((s) => {
                const on = chosen?.url === s.url;
                return (
                  <li key={s.url}>
                    <button
                      type="button"
                      onClick={() => choose(s)}
                      aria-pressed={on}
                      className={`flex w-full flex-col gap-1 rounded-md border bg-surface p-1 text-start ${
                        on ? "border-accent ring-2 ring-accent" : "border-border hover:border-accent"
                      }`}
                    >
                      <span className="block aspect-square w-full overflow-hidden rounded bg-background">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={s.url} alt="" loading="lazy" className="size-full object-contain" />
                      </span>
                      <span className="line-clamp-2 text-[11px] leading-tight text-muted">{s.credit}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {chosen && (
            <p className="text-sm">
              נבחרה תמונה. היא תישמר יחד עם המוצר כשתלחצו על שמירה.{" "}
              <a href={chosen.pageUrl} target="_blank" rel="noopener noreferrer" className="text-accent-text underline">
                לדף התמונה במאגר
              </a>{" "}
              <button type="button" onClick={() => setChosen(null)} className="text-accent-text underline">
                ביטול הבחירה
              </button>
            </p>
          )}
          <input type="hidden" name="imageSuggestion" value={chosen ? JSON.stringify(chosen) : ""} />
        </div>
      )}
    </div>
  );
}
