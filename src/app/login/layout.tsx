/* eslint-disable @next/next/no-img-element -- איור SVG סטטי */
import Link from "next/link";
import type { ReactNode } from "react";
import { BrandLogo } from "@/components/brand-logo";

/**
 * דפי הכניסה (סיסמה, אימות דו-שלבי): מחולקים לשניים כמו בעיצוב.
 * במחשב: פאנל השראה כהה משמאל והטופס מימין. בטלפון: ראש כהה קצר ומעליו גיליון הטופס
 */
export default function LoginLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row lg:gap-5 lg:p-5">
      {/* צד הטופס */}
      <div className="relative z-10 -mt-7 flex flex-1 flex-col items-center rounded-t-[28px] bg-background px-6 pt-7 pb-8 lg:order-none lg:mt-0 lg:max-w-[700px] lg:justify-center lg:rounded-none lg:px-10 lg:py-10 max-lg:order-2">
        <div className="flex w-full max-w-[400px] flex-col gap-5">
          {children}
          <nav aria-label="מידע משפטי" className="flex flex-wrap gap-x-4 gap-y-1 pt-2 text-xs text-muted">
            <Link href="/" className="hover:text-foreground hover:underline">
              דף הבית
            </Link>
            <Link href="/privacy" className="hover:text-foreground hover:underline">
              פרטיות
            </Link>
            <Link href="/cookies" className="hover:text-foreground hover:underline">
              מדיניות עוגיות
            </Link>
            <Link href="/cookies#settings" className="hover:text-foreground hover:underline">
              הגדרות עוגיות
            </Link>
          </nav>
        </div>
      </div>

      {/* פאנל השראה: במחשב */}
      <aside
        className="relative flex flex-1 flex-col items-start gap-5 overflow-hidden rounded-xl bg-ink p-14 max-lg:hidden"
        aria-hidden="true"
      >
        <div className="absolute top-[420px] left-[-160px] size-[520px] rounded-full bg-accent" />
        <div className="absolute top-[-90px] left-[380px] size-[260px] rounded-full bg-highlight blur-[30px]" />
        <div className="absolute top-[-40px] left-[-40px] size-[180px] rounded-full bg-[#3f6212]" />
        <Link href="/" className="relative" tabIndex={-1}>
          <BrandLogo tone="light" size="lg" />
        </Link>
        <p className="relative max-w-[520px] text-[36px] leading-[1.15] font-bold text-ink-foreground xl:text-[44px]">
          כל חודש אנחנו בודקים
          <br />
          שהספקים שלכם
          <br />
          עדיין <span className="text-highlight">הכי משתלמים</span>.
        </p>
        <p className="relative max-w-[480px] text-lg leading-[1.55] text-ink-muted">
          ההשוואה מתעדכנת כשהספקים משנים מחירים, ואנחנו מתריעים כשיש דרך זולה יותר.
        </p>
        <div className="relative h-[280px] w-[392px] shrink-0 xl:h-[340px] xl:w-[476px] 2xl:h-[400px] 2xl:w-[560px]">
          <div className="absolute top-0 right-0 h-[400px] w-[560px] origin-top-right scale-[0.7] xl:scale-[0.85] 2xl:scale-100">
            <img
              src="/landing/crate.svg"
              alt=""
              width={403}
              height={346}
              className="absolute top-[60px] left-[150px] h-[346px] w-[403px]"
            />
            <div className="absolute top-[20px] left-[11px] flex w-[330px] rotate-3 flex-col gap-2 rounded-lg bg-surface px-[18px] py-4 text-right shadow-[0_18px_40px_-8px_rgba(43,33,24,0.14)]">
              <p className="flex items-center gap-2 text-sm font-medium">
                <span className="size-2 rounded-full bg-good" />
                התראה חדשה · דוגמה
              </p>
              <p className="text-sm leading-[1.5] text-muted">
                ירקות הגליל הוריד מחיר על עגבניות שרי.
                <br />
                חיסכון של ₪180 בחודש בסל שלכם.
              </p>
              <p className="text-sm font-medium text-accent">לפרטים ←</p>
            </div>
          </div>
        </div>
      </aside>

      {/* ראש כהה: בטלפון ובטאבלט */}
      <header className="relative flex flex-col gap-1.5 overflow-hidden bg-ink px-6 pt-7 pb-14 lg:hidden">
        <div className="absolute top-[90px] left-[-90px] size-[260px] rounded-full bg-accent" aria-hidden="true" />
        <div
          className="absolute top-[-40px] right-[-50px] size-[150px] rounded-full bg-highlight blur-[20px]"
          aria-hidden="true"
        />
        <Link href="/" className="relative w-fit" aria-label="השוואת ספקים, דף הבית">
          <BrandLogo tone="light" size="lg" />
        </Link>
        <div className="relative flex items-end justify-between gap-3">
          <p className="text-[30px] leading-[1.25] font-bold text-ink-foreground">
            הספקים שלכם,
            <br />
            <span className="text-highlight">במחיר הכי טוב.</span>
          </p>
          <img
            src="/landing/crate.svg"
            alt=""
            width={134}
            height={115}
            className="-mb-1 h-[115px] w-[134px] shrink-0"
          />
        </div>
      </header>
    </div>
  );
}
