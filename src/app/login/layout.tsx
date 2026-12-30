/* eslint-disable @next/next/no-img-element -- איור SVG סטטי */
import Link from "next/link";
import type { ReactNode } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { GuestCta, NightPage } from "@/components/landing/night-shell";
import { NightVisual } from "@/components/landing/night-visual";
import { ProductMarquee } from "@/components/landing/product-marquee";
import { settingOn } from "@/lib/site-settings";

/**
 * דפי הכניסה (סיסמה, אימות דו-שלבי, קוד SMS) בצבעי "סטודיו לילה", כמו דף הנחיתה.
 * במחשב: הטופס מימין והארגז המצויר משמאל. בטלפון: ראש קצר עם הארגז ומתחתיו הטופס. בתחתית פס המוצרים
 */
export default async function LoginLayout({ children }: { children: ReactNode }) {
  const guest = await settingOn("guestInvoiceCheck");
  return (
    <NightPage>
      <div className="flex min-h-dvh flex-col">
        <div className="mx-auto flex w-full max-w-[90rem] flex-1 flex-col lg:flex-row lg:gap-8 lg:px-10 xl:px-20">
          {/* צד הטופס */}
          <div className="relative z-10 flex flex-col items-center px-5 pt-5 pb-8 lg:w-[470px] lg:shrink-0 lg:px-0 lg:py-8">
            <div className="flex w-full max-w-[440px] flex-col gap-5">
              <Link href="/" className="w-fit max-lg:hidden" aria-label="Supplier Trade, דף הבית">
                <BrandLogo tone="light" size="lg" />
              </Link>
              {/* בטלפון: לוגו וארגז קטן */}
              <div className="flex items-end justify-between gap-3 lg:hidden">
                <Link href="/" className="w-fit pb-2" aria-label="Supplier Trade, דף הבית">
                  <BrandLogo tone="light" size="lg" />
                </Link>
                <img src="/landing/crate.svg" alt="" width={134} height={115} className="h-[96px] w-[112px] shrink-0" />
              </div>
              {guest && <GuestCta />}
              <div className="flex flex-col gap-5 rounded-[22px] border-[1.5px] border-[#24494e] bg-surface p-5 sm:p-6">
                {children}
              </div>
              <nav aria-label="מידע משפטי" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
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

          {/* איור: במחשב */}
          <aside className="flex flex-1 flex-col items-center gap-4 pt-10 max-lg:hidden" aria-hidden="true">
            <p className="max-w-[520px] self-start text-[36px] leading-[1.15] font-light xl:text-[44px]">
              כל חודש אנחנו בודקים שהספקים שלכם
              <b className="font-bold text-[#ffb199]"> עדיין הכי משתלמים.</b>
            </p>
            <NightVisual className="h-[540px] w-[576px] [--nv-scale:0.9] xl:h-[600px] xl:w-[640px] xl:[--nv-scale:1]" />
          </aside>
        </div>
        <ProductMarquee size="sm" title="כל מה שהמסעדה קונה, מכל הספקים באזור" />
      </div>
    </NightPage>
  );
}
