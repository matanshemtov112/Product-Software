"use client";

export type AccountKind = "customer" | "supplier";

const LABELS: Record<AccountKind, string> = { customer: "מסעדה / עסק", supplier: "ספק" };
const PILL_LABELS: Record<AccountKind, string> = { customer: "אני עסק / מסעדה", supplier: "אני ספק" };

/**
 * בחירה בין חשבון מסעדה לחשבון ספק; שולחת את הבחירה בשדה kind.
 * variant="pill": מתג גלולה (חול עם בחירה כהה), כמו בדף הכניסה
 */
export function KindToggle({
  value,
  onChange,
  prefix = "",
  variant = "cards",
}: {
  value: AccountKind;
  onChange: (kind: AccountKind) => void;
  prefix?: string;
  variant?: "cards" | "pill";
}) {
  const pill = variant === "pill";
  return (
    <div
      role="radiogroup"
      aria-label="סוג החשבון"
      className={pill ? "flex w-fit gap-1 rounded-full bg-sand p-1" : "grid grid-cols-2 gap-2"}
    >
      {(["customer", "supplier"] as const).map((k) => (
        <button
          key={k}
          type="button"
          role="radio"
          aria-checked={value === k}
          onClick={() => onChange(k)}
          className={
            pill
              ? `rounded-full px-[18px] py-2 text-sm font-medium transition-colors ${value === k ? "bg-ink text-ink-foreground" : "text-muted hover:text-foreground"}`
              : `rounded-md border px-3 py-2 ${value === k ? "border-accent bg-accent-soft font-medium" : "border-border"}`
          }
        >
          {pill ? PILL_LABELS[k] : `${prefix}${LABELS[k]}`}
        </button>
      ))}
      <input type="hidden" name="kind" value={value} />
    </div>
  );
}
