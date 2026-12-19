"use client";

import { userMessage } from "@/lib/user-message";
import { useRef, useState, useTransition } from "react";
import { downscaleImage } from "@/lib/images/downscale";
import { uploadOfferImage } from "./actions";
import { toneStyle, type CategoryTone } from "@/lib/category-tone";

function CameraIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 8h3l1.5-2h7L17 8h3v11H4z M12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * תמונת המוצר ברשימה. לחיצה פותחת בחירת קובץ: מוסיפה תמונה כשאין, ומחליפה כשיש.
 */
export function OfferImage({
  offerId,
  src,
  name,
  variant,
  tone = "other",
}: {
  offerId: string;
  src: string | null;
  name: string;
  variant: "thumb" | "card";
  /** המחלקה של המוצר: קובעת את צבע הרקע מאחורי התמונה */
  tone?: CategoryTone;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // הקובץ שנבחר מחכה לתשובה על השאלה "מאשרים שימוש במסך הכניסה?"
  const [asking, setAsking] = useState<File | null>(null);

  const onFile = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setAsking(file);
  };

  const upload = (file: File, landingConsent: boolean) => {
    setAsking(null);
    startTransition(async () => {
      try {
        const form = new FormData();
        form.set("offerId", offerId);
        form.set("landingConsent", landingConsent ? "1" : "0");
        form.set("image", await downscaleImage(file));
        const result = await uploadOfferImage(form);
        if (result.error) setError(result.error);
      } catch (e) {
        setError(userMessage(e, "ההעלאה נכשלה"));
      }
      if (input.current) input.current.value = "";
    });
  };

  const box = variant === "thumb" ? "size-16 shrink-0 rounded-md" : "aspect-[4/3] w-full rounded-md";

  return (
    <div className={`relative ${variant === "card" ? "flex flex-col gap-1" : "flex flex-col items-center gap-1"}`}>
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={pending}
        title={src ? "החלפת תמונה" : "הוספת תמונה"}
        aria-label={src ? `החלפת התמונה של ${name}` : `הוספת תמונה ל${name}`}
        style={src ? toneStyle(tone) : undefined}
        className={`${box} group relative flex items-center justify-center overflow-hidden ${
          src
            ? "product-tile"
            : "border border-dashed border-border bg-background text-muted hover:border-accent hover:text-accent-text"
        }`}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={name} className={`size-full object-contain ${variant === "card" ? "p-3" : "p-1.5"}`} />
        ) : (
          <span className="flex flex-col items-center gap-0.5 text-xs">
            <CameraIcon size={variant === "card" ? 28 : 20} />
            {variant === "card" ? "הוספת תמונה" : "תמונה"}
          </span>
        )}
        {src && !pending && (
          <span className="absolute inset-x-0 bottom-0 bg-black/55 py-0.5 text-center text-xs text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
            החלפה
          </span>
        )}
        {pending && (
          <span className="absolute inset-0 flex items-center justify-center bg-surface/80 text-xs">מעלה…</span>
        )}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        className="hidden"
        onChange={(e) => onFile(e.target.files?.[0])}
      />
      {asking && (
        <LandingConsentQuestion
          onAnswer={(yes) => upload(asking, yes)}
          onCancel={() => {
            setAsking(null);
            if (input.current) input.current.value = "";
          }}
        />
      )}
      {error && (
        <p role="alert" className="max-w-40 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** השאלה שמופיעה אחרי בחירת תמונה: האם מותר להציג אותה גם בפס המוצרים במסך הכניסה של האתר */
export function LandingConsentQuestion({
  onAnswer,
  onCancel,
}: {
  onAnswer: (yes: boolean) => void;
  onCancel: () => void;
}) {
  return (
    <div role="dialog" aria-label="שימוש בתמונה במסך הכניסה" className="absolute top-full right-0 z-30 mt-1 flex w-64 flex-col gap-2 rounded-lg border border-border bg-surface p-3 text-sm shadow-lg">
      <p className="font-medium">מאשרים שנציג את התמונה גם במסך הכניסה של האתר?</p>
      <p className="text-xs text-muted">
        בפס המוצרים שבמסך הכניסה, בלי שם הספק ובלי מחיר. אפשר לבטל את האישור בכל רגע בעמוד המוצר.
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onAnswer(true)}
          className="rounded-full bg-accent px-3 py-1.5 text-xs font-medium text-accent-ink hover:bg-accent-strong"
        >
          כן, מאשרים
        </button>
        <button
          type="button"
          onClick={() => onAnswer(false)}
          className="rounded-full border border-border px-3 py-1.5 text-xs hover:bg-background"
        >
          לא, רק למוצר
        </button>
        <button type="button" onClick={onCancel} className="px-1 text-xs text-muted underline">
          ביטול
        </button>
      </div>
    </div>
  );
}
