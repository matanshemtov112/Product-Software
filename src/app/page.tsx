import type { Metadata } from "next";
import Link from "next/link";
import { BrandLogo } from "@/components/brand-logo";
import { HeroIllustration } from "@/components/landing/hero-illustration";
import { StepTags } from "@/components/landing/step-tags";
import { getSession } from "@/lib/auth/current";
import { HOME_BY_ROLE } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "השוואת ספקים · אותה סחורה, פחות כסף",
  description:
    "מעלים חשבונית או בונים סל קניות, ותוך דקה רואים איזה ספק הכי משתלם לעסק המזון שלכם, לפי הכמויות שאתם קונים וכולל מינימום הזמנה.",
};

const BENEFITS = [
  { title: "לפי הכמויות שלכם", body: "המחיר מחושב לפי היקף הרכש אצל כל ספק" },
  { title: "מינימום הזמנה בחשבון", body: "לא תופתעו בהזמנה הראשונה" },
  { title: "ספקים מאומתים", body: "רישיון עסק ותעודות נבדקים על ידינו" },
  { title: "בלי משלוחים נסתרים", body: "רק מינימום הזמנה של הספק" },
];

const FAQ = [
  { q: "כמה זה עולה?", a: "בתקופת הפיילוט השימוש חינם, גם לעסקים וגם לספקים." },
  { q: "המחירים כוללים מע״מ?", a: "לא. כל המחירים באתר מוצגים ללא מע״מ, כמו שספקים מתמחרים לעסקים." },
  {
    q: "יש דמי משלוח?",
    a: "לא מוסיפים דמי משלוח. ההשוואה כוללת את מינימום ההזמנה של כל ספק, כך שרואים מראש כמה באמת תשלמו.",
  },
  {
    q: "הספקים רואים את המחירים של המתחרים או את הפרטים שלי?",
    a: "לא. ספק רואה רק את המחירים שלו. את פרטי הקשר שלכם הוא מקבל רק אחרי שאישרתם הצעה שלו.",
  },
  {
    q: "מי בודק את הספקים?",
    a: 'כל ספק מעלה רישיון עסק (ויצרן גם רישיון יצרן ותעודת בריאות). רק אחרי שבדקנו את המסמכים הוא מקבל את התג "ספק מאומת".',
  },
];

const container = "mx-auto w-full max-w-[90rem] px-5 sm:px-10 xl:px-20";
const pill = "inline-flex items-center justify-center rounded-full font-medium whitespace-nowrap transition-colors";

export default async function Home() {
  const session = await getSession();
  const home = session ? HOME_BY_ROLE[session.role] : null;
  return (
    <div className="overflow-x-clip">
      <header className={`${container} relative z-10 flex items-center justify-between gap-3 py-[18px]`}>
        <Link href={home ?? "/"} aria-label="השוואת ספקים, דף הבית">
          <BrandLogo size="lg" />
        </Link>
        <nav aria-label="ניווט בדף" className="flex gap-8 text-sm font-medium text-muted max-lg:hidden">
          <a href="#how" className="hover:text-foreground">
            איך זה עובד
          </a>
          <a href="#suppliers" className="hover:text-foreground">
            לספקים
          </a>
          <a href="#faq" className="hover:text-foreground">
            שאלות נפוצות
          </a>
        </nav>
        <div className="flex gap-2 text-sm">
          {home ? (
            <Link href={home} className={`${pill} bg-accent px-5 py-2.5 text-white`}>
              לאזור שלי
            </Link>
          ) : (
            <>
              <Link
                href="/login"
                className={`${pill} border border-border bg-surface px-3.5 py-2 hover:bg-sand sm:px-5 sm:py-2.5`}
              >
                כניסה
              </Link>
              <Link
                href="/register?kind=customer"
                className={`${pill} bg-accent px-3.5 py-2 text-white sm:px-5 sm:py-2.5`}
              >
                הרשמה בחינם
              </Link>
            </>
          )}
        </div>
      </header>

      {/* פתיחה */}
      <section className="relative overflow-clip">
        <div className="absolute top-[-220px] right-[-60px] size-[420px] rounded-full bg-sand max-sm:hidden" />
        <div
          className={`${container} relative flex flex-col items-center gap-12 pt-8 pb-16 lg:flex-row lg:items-center lg:gap-12 lg:pt-14 lg:pb-24`}
        >
          <div className="relative z-10 flex w-full max-w-[620px] flex-col items-start gap-6 lg:flex-1">
            <span className="rounded-full bg-highlight px-3.5 py-1.5 text-xs font-medium text-[#2b2118]">
              חינם בתקופת הפיילוט · לעסקי מזון
            </span>
            <h1 className="text-[44px] leading-[1.05] font-extrabold sm:text-[64px] xl:text-[76px]">
              אותה סחורה.
              <br />
              <span className="text-accent">פחות כסף.</span>
            </h1>
            <p className="max-w-[560px] text-lg leading-[1.55] text-muted sm:text-xl">
              מעלים חשבונית או בונים סל קניות, ותוך דקה רואים איזה ספק הכי משתלם לכם, לפי הכמויות שאתם באמת קונים וכולל
              מינימום הזמנה.
            </p>
            <div className="flex flex-wrap gap-3 text-sm">
              <Link href={home ?? "/register?kind=customer"} className={`${pill} bg-accent px-7 py-[15px] text-white`}>
                {home ? "להמשיך לאזור שלי ←" : "להתחיל בדיקה בחינם ←"}
              </Link>
              {!home && (
                <Link href="/login" className={`${pill} border border-border bg-surface px-7 py-[15px] hover:bg-sand`}>
                  כבר יש לי חשבון
                </Link>
              )}
            </div>
            <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
              {["בלי התחייבות", "בלי כרטיס אשראי", "ספקים מאומתים"].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <span
                    className="flex size-5 items-center justify-center rounded-full bg-good-soft text-xs text-good"
                    aria-hidden="true"
                  >
                    ✓
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <HeroIllustration />
        </div>
      </section>

      {/* פס יתרונות */}
      <section className={container} aria-label="למה להשוות כאן">
        <ul className="grid gap-6 rounded-xl bg-ink px-8 py-8 sm:grid-cols-2 lg:px-10 xl:flex xl:justify-between">
          {BENEFITS.map((b) => (
            <li key={b.title} className="flex flex-col gap-1">
              <p className="text-xl leading-[1.35] font-semibold text-highlight">{b.title}</p>
              <p className="text-sm text-ink-muted">{b.body}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* איך זה עובד */}
      <section id="how" className={`${container} flex scroll-mt-4 flex-col items-center gap-8 pt-24 pb-16`}>
        <div className="flex flex-col items-center gap-8 text-center">
          <h2 className="text-[30px] leading-[1.15] font-bold sm:text-[40px]">איך זה עובד? שלוש תגיות, וזה סגור</h2>
          <p className="text-lg opacity-70">מהחשבונית הראשונה ועד הזמנה ישירה מהספק, בלי טלפונים ובלי עמלות.</p>
        </div>
        <StepTags />
      </section>

      {/* ספקים */}
      <section id="suppliers" className={`${container} scroll-mt-4 pb-16 lg:pb-24`}>
        <div className="relative flex flex-col items-start gap-6 overflow-clip rounded-xl bg-sand px-8 py-10 lg:flex-row lg:items-center lg:justify-between lg:px-12">
          <div
            className="absolute top-[-60px] left-[-60px] size-[240px] rounded-full bg-accent-soft"
            aria-hidden="true"
          />
          <div className="relative flex flex-col gap-2">
            <h2 className="text-2xl leading-[1.25] font-bold sm:text-[30px]">ספקים? לקוחות חדשים מחכים באזור שלכם</h2>
            <p className="text-lg leading-[1.55] text-muted">
              רואים מה עסקים באזור מחפשים, עונים לפניות ומעדכנים מחירון מאקסל.
            </p>
          </div>
          <Link
            href="/register?kind=supplier"
            className={`${pill} relative bg-ink px-7 py-[15px] text-sm text-ink-foreground hover:opacity-90`}
          >
            הרשמה לספק
          </Link>
        </div>
      </section>

      {/* שאלות נפוצות */}
      <section id="faq" className={`${container} scroll-mt-4 pb-16 lg:pb-24`}>
        <div className="mx-auto flex max-w-3xl flex-col gap-6">
          <h2 className="text-center text-[30px] leading-[1.15] font-bold">שאלות נפוצות</h2>
          <div className="flex flex-col gap-3">
            {FAQ.map((f) => (
              <details key={f.q} className="group rounded-lg border border-border bg-surface px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <span
                    className="text-xl leading-none text-accent transition-transform group-open:rotate-45"
                    aria-hidden="true"
                  >
                    +
                  </span>
                </summary>
                <p className="mt-2 leading-[1.55] text-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-border">
        <div className={`${container} flex flex-wrap items-center justify-between gap-4 py-7 text-xs text-muted`}>
          <p>המחירים מוצגים ללא מע״מ</p>
          <nav aria-label="מידע משפטי" className="flex flex-wrap gap-6">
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
      </footer>
    </div>
  );
}
