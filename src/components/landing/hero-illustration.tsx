/* eslint-disable @next/next/no-img-element -- איור SVG סטטי, אין צורך באופטימיזציית תמונות */

/**
 * איור הפתיחה של דף הנחיתה (מתוך Figma): סל ירקות, כרטיס השוואה לדוגמה, כרטיס חיסכון ומדבקת הנחה.
 * הקואורדינטות לפי מסגרת של 600×560; בטלפון ובמסך בינוני כל האיור מוקטן יחד.
 * כל המספרים כאן הם דוגמה ומסומנים כך (אין עדיין לקוחות אמיתיים)
 */
export function HeroIllustration() {
  return (
    <div
      className="relative mx-auto h-[327px] w-[350px] shrink-0 sm:h-[448px] sm:w-[480px] lg:mx-0 xl:h-[560px] xl:w-[600px]"
      aria-hidden="true"
    >
      <div className="absolute top-0 right-0 h-[560px] w-[600px] origin-top-right scale-[0.5833] sm:scale-[0.8] xl:scale-100">
        {/* קישוטי רקע */}
        <div className="absolute top-[-76px] left-[-120px] size-[680px] rounded-full bg-accent-soft" />
        <div className="absolute top-[364px] left-[-40px] size-[260px] rounded-full bg-good-soft" />
        <div className="absolute top-[4px] left-[460px] size-[140px] rounded-full bg-highlight blur-[20px]" />
        <div
          className="absolute top-[504px] left-[560px] h-[140px] w-[220px]"
          style={{
            backgroundImage: "radial-gradient(circle, var(--accent) 2.5px, transparent 3px)",
            backgroundSize: "26px 26px",
            backgroundPosition: "-10.5px -10.5px",
          }}
        />

        <img src="/landing/crate.svg" alt="" width={560} height={480} className="absolute top-[60px] left-[40px]" />

        {/* כרטיס חיסכון כהה */}
        <div className="absolute top-[364px] left-[-15px] flex w-[270px] rotate-[4deg] flex-col gap-1 rounded-lg bg-ink p-5 text-right drop-shadow-[0_18px_20px_rgba(43,33,24,0.14)]">
          <p className="text-sm text-ink-muted">חיסכון אפשרי בחודש · דוגמה</p>
          <p className="text-[40px] leading-[1.1] font-extrabold text-highlight">₪1,240</p>
          <p className="text-xs text-ink-muted">₪14,880 בשנה, אחרי מינימום הזמנה</p>
        </div>

        {/* כרטיס השוואה לבן */}
        <div className="absolute top-0 left-[305px] flex w-[300px] -rotate-3 flex-col gap-3 rounded-lg bg-surface px-5 py-[18px] shadow-[0_18px_40px_-8px_rgba(43,33,24,0.14)]">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium">סל ירקות חודשי</p>
            <p className="text-xs text-muted">דוגמה</p>
          </div>
          <CompareRow name="ירקות הגליל" price="₪3,180" bar="w-full bg-good" best />
          <CompareRow name="שוק השרון" price="₪3,560" bar="w-[86%] bg-border" />
          <CompareRow name="הספק שלכם היום" price="₪4,420" bar="w-[72%] bg-accent-soft" />
        </div>

        {/* מדבקת הנחה */}
        <div className="absolute top-[368px] left-[480px] flex size-[104px] -rotate-12 flex-col items-center justify-center rounded-full bg-highlight text-[#2b2118]">
          <p className="text-[30px] leading-tight font-extrabold" dir="ltr">
            -28%
          </p>
          <p className="text-xs">על עגבניות</p>
        </div>
      </div>
    </div>
  );
}

function CompareRow({ name, price, bar, best }: { name: string; price: string; bar: string; best?: boolean }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <p className="text-sm">{name}</p>
          {best && (
            <span className="rounded-full bg-good-soft px-2.5 py-[3px] text-xs font-medium text-good">הכי משתלם</span>
          )}
        </div>
        <p className={`text-sm font-medium ${best ? "text-good" : ""}`}>{price}</p>
      </div>
      <div className={`h-2 rounded-full ${bar}`} />
    </div>
  );
}
