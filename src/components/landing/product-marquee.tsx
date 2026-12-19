/* eslint-disable @next/next/no-img-element -- תמונות סטטיות קטנות, מוכנות בגודל הנכון */

/**
 * פס המוצרים שזז בתחתית מסך הכניסה. כדי להוסיף או להחליף מוצר: לשים קובץ webp שקוף בתיקייה
 * public/landing/products ולהוסיף אותו לרשימה. מי שביקש פחות תנועה במכשיר רואה פס עומד.
 */
export const MARQUEE_PRODUCTS: { file: string; name: string }[] = [
  { file: "soy-oil", name: "שמן סויה, ג׳ריקן" },
  { file: "sugar", name: "סוכר לבן" },
  { file: "kraft-box", name: "קופסא BIO 1" },
  { file: "steak", name: "סטייק" },
  { file: "vodka", name: "וודקה" },
  { file: "plum-sauce", name: "רוטב שזיפים" },
  { file: "yellow-cheese", name: "גבינה צהובה" },
  { file: "fries", name: "צ׳יפס קפוא" },
  { file: "corn", name: "תירס מתוק" },
  { file: "flour", name: "קמח חיטה לבן" },
  { file: "peanut-butter", name: "חמאת בוטנים" },
  { file: "olive-oil", name: "שמן זית" },
  { file: "green-beans", name: "שעועית ירוקה קפואה" },
  { file: "sriracha", name: "סרירצ׳ה" },
  { file: "tahini", name: "טחינה" },
  { file: "ground-beef", name: "בשר טחון" },
  { file: "floor-cleaner", name: "מנקה רצפות" },
  { file: "mozzarella", name: "מוצרלה מגוררת" },
  { file: "edamame", name: "פולי סויה קפואים" },
  { file: "sesame-oil", name: "שמן שומשום" },
  { file: "rice", name: "אורז קלרוז, שק" },
  { file: "salt", name: "מלח" },
  { file: "gin", name: "ג׳ין" },
  { file: "chicken-breast", name: "חזה עוף" },
  { file: "dish-paste", name: "משחת כלים" },
  { file: "demerara-sugar", name: "סוכר חום דמררה" },
  { file: "white-box", name: "קופסאת מטוגנים" },
];

export function ProductMarquee({ size = "lg", title }: { size?: "sm" | "lg"; title: string }) {
  const item = size === "sm" ? "w-[72px]" : "w-[88px] sm:w-[104px]";
  const tile = size === "sm" ? "size-[72px] rounded-xl p-[7px]" : "size-[88px] rounded-2xl p-2.5 sm:size-[104px]";
  const label = size === "sm" ? "text-[11px]" : "text-xs sm:text-[13px]";
  return (
    <section className="border-t border-[#24494e] bg-[#0a2226] pt-4 pb-[22px]" aria-label={title}>
      <div className="mx-5 mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 sm:mx-10 xl:mx-20">
        <p className="text-[15px] text-[#a9c0bd]">{title}</p>
        <p className="text-[11px] text-[#7f9895]">המוצרים והמותגים מוצגים להמחשה בלבד, ואין קשר בינם לבין האתר</p>
      </div>
      <div className="marquee overflow-hidden" dir="ltr">
        <ul className="marquee-track flex w-max items-start gap-3" dir="ltr">
          {[...MARQUEE_PRODUCTS, ...MARQUEE_PRODUCTS].map((p, i) => (
            <li
              key={i}
              aria-hidden={i >= MARQUEE_PRODUCTS.length || undefined}
              className={`${item} flex flex-none flex-col items-center gap-1.5`}
            >
              <div className={`${tile} border-2 border-[#2f5f64] bg-[#143a3f]`}>
                <img
                  src={`/landing/products/${p.file}.webp`}
                  alt=""
                  loading="eager"
                  decoding="async"
                  draggable={false}
                  className="size-full object-contain drop-shadow-[0_6px_8px_rgba(0,0,0,0.35)]"
                />
              </div>
              <span dir="rtl" className={`${label} line-clamp-2 text-center leading-tight text-[#e8e1d4]`}>
                {p.name}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
