/* eslint-disable @next/next/no-img-element -- איור SVG סטטי */

/**
 * האיור של מסך הכניסה בצבעי "סטודיו לילה": ארגז הירקות המצויר על עיגול אור חם,
 * כרטיס השוואה, כרטיס חיסכון ומדבקה. הקואורדינטות לפי מסגרת של 640×600, ובמסכים קטנים יותר הכול מוקטן יחד.
 * כל המספרים כאן הם דוגמה ומסומנים כך (אין עדיין לקוחות אמיתיים)
 */
export function NightVisual({ className = "" }: { className?: string }) {
  return (
    <div className={`relative shrink-0 ${className}`} aria-hidden="true">
      <div className="absolute top-0 left-0 h-[600px] w-[640px] origin-top-left scale-[var(--nv-scale,1)]">
        <div
          className="absolute top-[40px] left-[60px] size-[520px] rounded-full opacity-95"
          style={{ background: "radial-gradient(circle at 50% 45%, #f6d9c4 0, #e9b99a 55%, #ffb19900 72%)" }}
        />
        <div className="absolute top-[-20px] right-[-40px] size-[300px] rounded-full bg-[#ff7a5914]" />
        <div
          className="absolute bottom-[30px] left-[30px] h-[120px] w-[170px] opacity-60"
          style={{
            backgroundImage: "radial-gradient(#ff7a59 1.6px, transparent 1.8px)",
            backgroundSize: "16px 16px",
          }}
        />
        <img
          src="/landing/crate.svg"
          alt=""
          width={540}
          height={464}
          className="absolute top-[110px] left-[70px] w-[540px] drop-shadow-[0_26px_26px_rgba(0,0,0,0.45)]"
        />

        {/* השוואה לדוגמה */}
        <div className="absolute top-[20px] left-[300px] w-[260px] -rotate-3 rounded-2xl bg-[#f4efe6] px-4 py-3 text-[#0d2b2f] shadow-[0_20px_40px_-18px_rgba(0,0,0,0.6)]">
          <p className="mb-1.5 text-xs text-[#5c6f6d]">סל חודשי · דוגמה</p>
          {(
            [
              ["ספקי הגליל", "₪3,180", "100%", true],
              ["השרון סחר", "₪3,560", "88%", false],
              ["הספק שלכם", "₪4,420", "80%", false],
            ] as const
          ).map(([name, total, width, best]) => (
            <p
              key={name}
              className={`relative z-0 my-1 flex justify-between px-2 py-[3px] text-[13px] ${best ? "font-bold text-white" : ""}`}
            >
              <span>{name}</span>
              <span
                className={`absolute inset-y-0 left-auto right-0 -z-10 rounded-md ${best ? "bg-[#3f8f6b]" : "bg-[#e8ded0]"}`}
                style={{ width }}
              />
              <b>{total}</b>
            </p>
          ))}
        </div>

        {/* חיסכון לדוגמה */}
        <div className="absolute top-[440px] left-[10px] -rotate-[4deg] rounded-2xl border-[1.5px] border-[#2b5a60] bg-[#143a3f] px-4 py-3 text-[#f4efe6] shadow-[0_20px_40px_-18px_rgba(0,0,0,0.6)]">
          <p className="mb-1 text-xs text-[#a9c0bd]">חיסכון אפשרי בחודש · דוגמה</p>
          <p className="text-[34px] leading-[1.1] font-bold text-[#ffb199]">₪1,240</p>
          <p className="text-xs text-[#a9c0bd]">על אותה רשימת קניות</p>
        </div>

        {/* מדבקה */}
        <div className="absolute top-[400px] right-[40px] grid size-[104px] rotate-[10deg] place-content-center rounded-full bg-[#fbbf24] text-center leading-none font-extrabold text-[#2a0d05]">
          <span className="text-[26px]">28%</span>
          <span className="mt-1 text-[11px] leading-[1.2] font-semibold">
            פחות על שמן
            <br />
            דוגמה
          </span>
        </div>
      </div>
    </div>
  );
}
