/* eslint-disable @next/next/no-img-element -- אייקוני SVG סטטיים */

/**
 * "איך זה עובד": שלוש תגיות תלויות על חבל (מתוך Figma).
 * האייקונים יוצאו מ-Figma כשהם כבר מוטים בזווית של התגית, ולכן מיישרים אותם בחזרה (iconTilt)
 */
const STEPS = [
  {
    n: 1,
    title: "מצלמים חשבונית",
    body: "או בוחרים מוצרים מהרשימה",
    icon: { src: "/landing/step-invoice.svg", w: 71, h: 92 },
    card: "bg-accent text-accent-ink",
    tilt: "-rotate-3",
    iconTilt: "rotate-3",
    drop: "lg:mt-[13px]",
  },
  {
    n: 2,
    title: "משווים בין כל הספקים",
    body: "לפי הכמויות שלכם וכולל מינימום",
    icon: { src: "/landing/step-scale.svg", w: 69, h: 72 },
    card: "bg-highlight text-[#2b2118]",
    tilt: "rotate-2",
    iconTilt: "-rotate-2",
    drop: "lg:mt-[50px]",
  },
  {
    n: 3,
    title: "משאירים פנייה, הספק חוזר אליכם",
    body: "בחינם לעסקים, ובלי כרטיס אשראי",
    icon: { src: "/landing/step-jar.svg", w: 58, h: 96 },
    card: "bg-good text-background",
    tilt: "-rotate-2",
    iconTilt: "rotate-2",
    drop: "lg:mt-[19px]",
  },
];

export function StepTags() {
  return (
    <div className="relative w-full max-w-[1280px]">
      {/* החבל: קו מנוקד מעוקל שנמתח לכל הרוחב */}
      <svg
        className="pointer-events-none absolute inset-x-0 top-0 hidden h-[60px] w-full lg:block"
        viewBox="0 0 1280 60"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 10 Q640 70 1280 10"
          fill="none"
          stroke="var(--muted)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray="2 8"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <ol className="relative flex flex-col items-center gap-8 lg:flex-row lg:items-start lg:justify-center lg:gap-[73px]">
        {STEPS.map((s) => (
          <li
            key={s.n}
            className={`relative flex w-full max-w-[320px] ${s.tilt} ${s.drop} flex-col items-center gap-1.5 rounded-lg px-7 pt-10 pb-7 text-center shadow-[0_18px_40px_-8px_rgba(43,33,24,0.14)] ${s.card}`}
          >
            <span className="absolute top-3 left-1/2 size-4 -translate-x-1/2 rounded-full bg-background" />
            <span className="flex size-24 items-center justify-center rounded-full bg-background">
              <img src={s.icon.src} alt="" width={s.icon.w} height={s.icon.h} className={s.iconTilt} />
            </span>
            <span className="text-[40px] leading-[1.1] font-black">{s.n}</span>
            <h3 className="text-xl leading-[1.35] font-semibold">{s.title}</h3>
            <p className="leading-[1.55]">{s.body}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
