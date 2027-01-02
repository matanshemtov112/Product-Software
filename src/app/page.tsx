import type { Metadata } from "next";
import Link from "next/link";
import { NightVisual } from "@/components/landing/night-visual";
import { ProductMarquee } from "@/components/landing/product-marquee";
import {
  GuestCta,
  NightFooter,
  NightHeader,
  NightPage,
  nightContainer as container,
  pill,
} from "@/components/landing/night-shell";
import { StepTags } from "@/components/landing/step-tags";
import { LoginForm } from "./login/login-form";
import { settingOn } from "@/lib/site-settings";
import { getSession } from "@/lib/auth/current";
import { HOME_BY_ROLE } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Supplier Trade · אותה סחורה, פחות כסף",
  description:
    "מעלים חשבונית או בונים סל קניות, ותוך דקה רואים איזה ספק הכי משתלם לעסק המזון שלכם, לפי הכמויות שאתם קונים וכולל מינימום הזמנה.",
};

const BENEFITS = [
  { title: "לפי הכמויות שלכם", body: "המחיר מחושב לפי היקף הרכש אצל כל ספק" },
  { title: "מינימום הזמנה בחשבון", body: "לא תופתעו בהזמנה הראשונה" },
  { title: "תג ספק מאומת", body: "לספקים שהרישיונות שלהם נבדקו על ידינו" },
  { title: "בלי משלוחים נסתרים", body: "רק מינימום הזמנה של הספק" },
];

/** שאלות נפוצות לעסקים (מסעדות וקונים) */
const FAQ_BUSINESS = [
  {
    q: "כמה זה עולה?",
    a: "ההשוואה ושליחת פניות לספקים חינם לעסקים, ללא התחייבות. אם בעתיד יהיו כלים נוספים בתשלום, נודיע 30 יום מראש, ותשלמו רק אם תבחרו בהם.",
  },
  { q: "המחירים כוללים מע״מ?", a: "לא. כל המחירים באתר מוצגים ללא מע״מ, כמו שספקים מתמחרים לעסקים." },
  {
    q: "יש דמי משלוח?",
    a: "לא מוסיפים דמי משלוח. ההשוואה כוללת את מינימום ההזמנה של כל ספק, כך שרואים מראש כמה באמת תשלמו.",
  },
  {
    q: "מה הספק רואה עליי?",
    a: "בהשוואה הספקים לא רואים אתכם, ואתם רואים אותם בלי שמות (ספק א׳, ספק ב׳). רק כשאתם בוחרים ספק ומשאירים לו פנייה, הוא מקבל מיד את שם העסק, הכתובת, איש הקשר, הטלפון, ההערות והסל, ויוצר איתכם קשר.",
  },
  {
    q: "מי בודק את הספקים?",
    a: 'ספק יכול להעלות רישיון עסק (ויצרן גם רישיון יצרן ותעודת בריאות). רק אחרי שבדקנו את המסמכים הוא מקבל את התג "ספק מאומת". ספק שלא העלה מסמכים מסומן "טרם אומת". התג לא אומר שבדקנו את איכות המוצרים.',
  },
];

/** שאלות נפוצות לספקים */
const FAQ_SUPPLIER = [
  {
    q: "כמה זה עולה לספק?",
    a: "ההצטרפות והמחירון בחינם. משלמים רק על פנייה מלקוח חדש, לפי שווי הסל שלו. המחירים לכל פנייה יפורסמו לפני שנתחיל לגבות, ועד אז אין חיוב.",
  },
  {
    q: "מה אני רואה על הלקוח?",
    a: "עסק שבחר בכם משאיר פנייה, ואתם מקבלים מיד את שם העסק, הכתובת, איש הקשר, הטלפון, ההערות והמוצרים והכמויות שהוא מבקש. מכאן אתם יוצרים איתו קשר.",
  },
  {
    q: "ספקים אחרים רואים את המחירים שלי?",
    a: "לא. כל ספק רואה רק את המחירים שלו. כשלפחות 5 ספקים מוכרים את אותו מוצר, תראו אם אתם בין הזולים, בלי שמות ובלי מחירים של אחרים.",
  },
  {
    q: "מי רואה את המחירים שלי?",
    a: "עסקים שנמצאים באזורי החלוקה שסימנתם במפה, כשהם משווים מחירים למוצרים שאתם מוכרים.",
  },
  {
    q: "איך מעדכנים מחירון?",
    a: "אפשר לעדכן מוצר אחד בכל פעם, או להוריד את המחירון לאקסל, לעדכן ולהעלות אותו בחזרה.",
  },
];

export default async function Home() {
  const session = await getSession();
  const home = session ? HOME_BY_ROLE[session.role] : null;
  const guest = await settingOn("guestInvoiceCheck");
  return (
    <NightPage>
      <NightHeader home={home} />

      {/* פתיחה: טקסט, בדיקה בלי הרשמה וכניסה מימין; ארגז ירקות וכרטיסי דוגמה משמאל */}
      <section className={`${container} grid items-start gap-8 pt-2 pb-10 lg:grid-cols-[470px_1fr] lg:gap-8 lg:pb-14`}>
        <div className="relative z-10 flex flex-col" data-login-scope data-kind="customer">
          {/* בטלפון: הארגז מעל הכותרת */}
          <NightVisual className="mx-auto mb-1 h-[300px] w-[320px] [--nv-scale:0.5] sm:h-[420px] sm:w-[448px] sm:[--nv-scale:0.7] lg:hidden" />
          <span className="w-fit rounded-full bg-[#ff7a5926] px-3.5 py-1.5 text-[13px] font-semibold text-[#ffb199]">
            מחירים מהספקים עצמם · לפי הכמות שלכם
          </span>
          <h1 className="mt-3.5 mb-3 text-[44px] leading-[1.04] font-light sm:text-[60px]">
            אותה סחורה.
            <br />
            <b className="font-bold text-[#ffb199]">פחות כסף.</b>
          </h1>
          <p className="mb-[18px] max-w-[440px] text-[17px] text-muted">
            מעלים חשבונית או בונים סל, ורואים מיד איזה ספק נותן את המחיר הכי טוב לכל מוצר, לפי הכמויות של העסק.
          </p>
          {guest && !home && <GuestCta className="mb-3" />}
          <div className="rounded-[22px] border-[1.5px] border-[#24494e] bg-surface p-[18px]">
            {home ? (
              <div className="flex flex-col gap-3">
                <p className="font-medium">אתם מחוברים{session ? ` כ-${session.name}` : ""}.</p>
                <Link href={home} className={`${pill} h-12 bg-accent text-accent-ink hover:bg-accent-strong`}>
                  להמשיך לאזור שלי ←
                </Link>
              </div>
            ) : (
              <LoginForm initialKind="customer" compact />
            )}
          </div>
          <ul className="mt-3.5 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted">
            {["חינם לעסקים, ללא התחייבות", "הספקים לא רואים מחירים של מתחרים", "מחירים לפני מע״מ"].map((t) => (
              <li key={t}>
                <span className="font-bold text-accent" aria-hidden="true">
                  ✓{" "}
                </span>
                {t}
              </li>
            ))}
          </ul>
          {/* משפט לפי הסוג שנבחר בטופס (עסק או ספק); בלי כפתור, כי ההרשמה כבר בטופס */}
          <div
            id="suppliers"
            className="relative mt-5 scroll-mt-4 overflow-clip rounded-[22px] border-[1.5px] border-[#24494e] bg-surface px-[18px] py-4"
          >
            <div
              className="absolute top-[-40px] left-[-40px] size-[110px] rounded-full bg-accent-soft"
              aria-hidden="true"
            />
            <div className="kind-supplier relative flex flex-col gap-1">
              <h2 className="text-lg leading-[1.3] font-bold">ספקים? לקוחות חדשים מחכים באזור שלכם</h2>
              <p className="text-sm leading-[1.55] text-muted">
                מעלים מחירון בחינם ומקבלים פניות מעסקים חדשים באזור. משלמים רק על פנייה מלקוח חדש.
              </p>
            </div>
            <div className="kind-customer relative flex flex-col gap-1">
              <h2 className="text-lg leading-[1.3] font-bold">הספקים באזור שלכם, בהשוואה אחת</h2>
              <p className="text-sm leading-[1.55] text-muted">
                בלי טלפונים ובלי הצעות מחיר. רואים מי הכי זול לכל מוצר, ומשאירים פנייה. חינם, ללא התחייבות.
              </p>
            </div>
          </div>
        </div>
        <NightVisual className="h-[540px] w-[576px] justify-self-center [--nv-scale:0.9] max-lg:hidden xl:h-[600px] xl:w-[640px] xl:[--nv-scale:1]" />
      </section>

      <ProductMarquee title="כל מה שהמסעדה קונה, מהספקים באזור" />

      <div className="pt-16">
      {/* פס יתרונות */}
      <section className={container} aria-label="למה להשוות כאן">
        <ul className="grid gap-6 rounded-xl border border-border bg-surface px-8 py-8 sm:grid-cols-2 lg:px-10 xl:flex xl:justify-between">
          {BENEFITS.map((b) => (
            <li key={b.title} className="flex flex-col gap-1">
              <p className="text-xl leading-[1.35] font-semibold text-highlight">{b.title}</p>
              <p className="text-sm text-muted">{b.body}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* איך זה עובד */}
      <section id="how" className={`${container} flex scroll-mt-4 flex-col items-center gap-8 pt-24 pb-16`}>
        <div className="flex flex-col items-center gap-8 text-center">
          <h2 className="flex flex-col gap-1 text-[30px] leading-[1.15] font-bold sm:text-[40px]">
            <span>איך זה עובד?</span>
            <span>3 פעולות וסיימתם!</span>
          </h2>
          <p className="text-lg opacity-70">
            מהחשבונית הראשונה ועד פנייה לספק שחוזר אליכם. חינם לעסקים, ללא התחייבות.
          </p>
        </div>
        <StepTags />
      </section>

      {/* שאלות נפוצות */}
      <section id="faq" className={`${container} scroll-mt-4 pb-16 lg:pb-24`}>
        <div className="mx-auto flex max-w-5xl flex-col gap-6">
          <h2 className="text-center text-[30px] leading-[1.15] font-bold">שאלות נפוצות</h2>
          <div className="grid gap-8 md:grid-cols-2">
            {[
              { title: "לעסקים", items: FAQ_BUSINESS },
              { title: "לספקים", items: FAQ_SUPPLIER },
            ].map((group) => (
              <div key={group.title} className="flex flex-col gap-3">
                <h3 className="text-lg font-semibold text-highlight">{group.title}</h3>
                {group.items.map((f) => (
                  <details key={f.q} className="group rounded-lg border border-border bg-surface px-5 py-4">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium [&::-webkit-details-marker]:hidden">
                      {f.q}
                      <span
                        className="text-xl leading-none text-accent-text transition-transform group-open:rotate-45"
                        aria-hidden="true"
                      >
                        +
                      </span>
                    </summary>
                    <p className="mt-2 leading-[1.55] text-muted">{f.a}</p>
                  </details>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      </div>
      <NightFooter />
    </NightPage>
  );
}
