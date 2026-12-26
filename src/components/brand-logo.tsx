/* eslint-disable @next/next/no-img-element -- לוגו SVG סטטי (והאנימציה שבתוכו) */
/**
 * הלוגו: ST (ה-S בקרם, ה-T כהה) בריבוע מעוגל אלמוגי, ושם האתר.
 * tone="light" לרקע כהה: שם האתר בקרם
 */
export function BrandMark({ className = "size-9" }: { className?: string; tone?: "dark" | "light" }) {
  return <img src="/brand/st-mark.svg" alt="" width={36} height={36} className={`shrink-0 ${className}`} />;
}

export function BrandLogo({ tone = "dark", size = "md" }: { tone?: "dark" | "light"; size?: "md" | "lg" }) {
  return (
    <span className="flex items-center gap-2.5">
      <BrandMark tone={tone} />
      <span
        dir="ltr"
        className={`font-bold whitespace-nowrap ${size === "lg" ? "text-lg sm:text-xl" : "text-lg"} ${tone === "light" ? "text-[#f4efe6]" : ""}`}
      >
        Supplier Trade
      </span>
    </span>
  );
}

/** מסך טעינה בין מסכים: הלוגו המלא, והחץ הירוק רץ על ה-S והגג וממשיך בעיגול סביב ה-ST */
export function BrandLoader({ label = "טוען…" }: { label?: string }) {
  return (
    <div className="flex min-h-[55vh] flex-col items-center justify-center gap-3" role="status" aria-live="polite">
      <img src="/brand/st-loader-full.svg" alt="" width={200} height={209} className="h-auto w-[200px]" />
      <span className="text-sm text-muted">{label}</span>
    </div>
  );
}

/**
 * שכבת טעינה על כל המסך בזמן שהשרת עובד (שמירת סל וחישוב ההצעות, קריאת חשבונית):
 * הלוגו המונפש וטקסט שאומר מה קורה. נשארת עד שהדף הבא מוכן.
 */
export function BusyOverlay({ show, label }: { show: boolean; label: string }) {
  if (!show) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-background/90 backdrop-blur-sm"
      role="status"
      aria-live="polite"
    >
      <img src="/brand/st-loader-full.svg" alt="" width={200} height={209} className="h-auto w-[180px]" />
      <span className="px-6 text-center font-medium">{label}</span>
    </div>
  );
}
