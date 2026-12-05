/** הלוגו: עיגול טרקוטה עם סל, ושם האתר. tone="light" לרקע כהה */
export function BrandMark({ className = "size-9" }: { className?: string }) {
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full bg-accent text-white ${className}`}>
      <svg
        width="19"
        height="19"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M5 11h14l-1.5 8.5a2 2 0 0 1-2 1.5h-7a2 2 0 0 1-2-1.5z" />
        <path d="M8 11l4-7 4 7" />
      </svg>
    </span>
  );
}

export function BrandLogo({ tone = "dark", size = "md" }: { tone?: "dark" | "light"; size?: "md" | "lg" }) {
  return (
    <span className="flex items-center gap-2.5">
      <BrandMark />
      <span
        className={`font-bold whitespace-nowrap ${size === "lg" ? "text-lg sm:text-xl" : "text-lg"} ${tone === "light" ? "text-ink-foreground" : ""}`}
      >
        השוואת ספקים
      </span>
    </span>
  );
}
