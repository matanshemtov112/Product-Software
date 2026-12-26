import Link from "next/link";
import type { ReactNode } from "react";
import { BrandLogo } from "@/components/brand-logo";

export const nightContainer = "mx-auto w-full max-w-[90rem] px-5 sm:px-10 xl:px-20";
export const pill = "inline-flex items-center justify-center rounded-full font-bold whitespace-nowrap transition-colors";

/** הכותרת של הדפים הציבוריים בצבעי "סטודיו לילה" (דף הנחיתה, בדיקה בלי הרשמה) */
export function NightHeader({ home, nav = true }: { home: string | null; nav?: boolean }) {
  return (
    <header className={`${nightContainer} relative z-10 flex items-center gap-7 py-[18px]`}>
      <Link href={home ?? "/"} aria-label="Supplier Trade, דף הבית">
        <BrandLogo tone="light" size="lg" />
      </Link>
      {nav && (
        <nav aria-label="ניווט בדף" className="flex gap-6 text-[15px] text-muted max-lg:hidden">
          <Link href="/#how" className="hover:text-foreground">
            איך זה עובד
          </Link>
          <Link href="/#suppliers" className="hover:text-foreground">
            לספקים
          </Link>
          <Link href="/#faq" className="hover:text-foreground">
            שאלות נפוצות
          </Link>
        </nav>
      )}
      <div className="ms-auto flex gap-2 text-sm">
        {home ? (
          <Link href={home} className={`${pill} h-11 bg-accent px-5 text-accent-ink hover:bg-accent-strong`}>
            לאזור שלי
          </Link>
        ) : (
          <>
            <Link
              href="/login"
              className={`${pill} h-10 px-4 shadow-[inset_0_0_0_1.5px_#3c6a6f] hover:bg-surface sm:h-11 sm:px-5`}
            >
              כניסה
            </Link>
            <Link
              href="/register?kind=customer"
              className={`${pill} h-10 bg-accent px-4 text-accent-ink hover:bg-accent-strong sm:h-11 sm:px-5`}
            >
              הרשמה
            </Link>
          </>
        )}
      </div>
    </header>
  );
}

export function NightFooter() {
  return (
    <footer className="border-t border-border">
      <div className={`${nightContainer} flex flex-wrap items-center justify-between gap-4 py-7 text-xs text-muted`}>
        <p>המחירים מוצגים ללא מע״מ</p>
        <nav aria-label="מידע משפטי" className="flex flex-wrap gap-6">
          <Link href="/terms" className="hover:text-foreground hover:underline">
            תנאי שימוש
          </Link>
          <Link href="/terms/suppliers" className="hover:text-foreground hover:underline">
            הסכם ספקים
          </Link>
          <Link href="/privacy" className="hover:text-foreground hover:underline">
            פרטיות
          </Link>
          <Link href="/accessibility" className="hover:text-foreground hover:underline">
            הצהרת נגישות
          </Link>
          <Link href="/cookies" className="hover:text-foreground hover:underline">
            מדיניות עוגיות
          </Link>
          <Link href="/cookies#settings" className="hover:text-foreground hover:underline">
            הגדרות עוגיות
          </Link>
        </nav>
      </div>
    </footer>
  );
}

export function NightPage({ children }: { children: ReactNode }) {
  return <div className="theme-night min-h-dvh overflow-x-clip">{children}</div>;
}

function CameraIcon() {
  return (
    <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  );
}

/**
 * התיבה הירוקה "נסו עכשיו, בלי הרשמה" (הירוק של העלים בארגז המצויר). מוצגת רק כשהבדיקה לאורחים פועלת
 */
export function GuestCta({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/try"
      className={`group flex flex-wrap items-center gap-3 rounded-[18px] border-[1.5px] border-[#5b8a24] bg-[#3f6212] px-3.5 py-3 text-[#f4efe6] shadow-[0_14px_30px_-14px_rgba(63,98,18,0.9)] transition hover:bg-[#46701a] ${className}`}
    >
      <span className="grid size-12 shrink-0 place-items-center rounded-[14px] bg-[#2a4209] text-[#c7e08f]">
        <CameraIcon />
      </span>
      <span className="min-w-0 flex-1">
        <strong className="block text-[17px]">נסו עכשיו, בלי הרשמה</strong>
        <span className="block text-[13px] leading-[1.3]">
          צלמו חשבונית של ספק ותראו כמה הייתם חוסכים. שמות הספקים נחשפים אחרי הרשמה
        </span>
      </span>
      <span className="rounded-full bg-[#f4efe6] px-4 py-2.5 text-center text-sm font-bold whitespace-nowrap text-[#2a4209] max-sm:w-full">
        צלמו חשבונית
      </span>
    </Link>
  );
}
