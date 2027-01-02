import Link from "next/link";
import { requireRole } from "@/lib/auth/current";
import { shekels } from "@/lib/format";
import { supplierForUser } from "@/lib/supplier/catalog";
import {
  MARKET_BAND_HINT,
  MARKET_BAND_LABEL,
  MARKET_BANDS,
  MIN_SUPPLIERS,
  TOP_CHEAPEST,
  nextMarketUpdate,
  type MarketBand,
} from "@/lib/supplier/market";
import { supplierMarket } from "@/lib/supplier/market-load";

const BAND_STYLE: Record<MarketBand, string> = {
  TOP: "bg-good-soft text-good",
  NEAR: "bg-accent-soft text-foreground",
  FAR: "bg-[#fff4c2] text-[#6b5500]",
  VERY_FAR: "bg-background text-danger",
};

const dayLabel = (d: Date) =>
  d.toLocaleDateString("he-IL", { timeZone: "Asia/Jerusalem", weekday: "long", day: "numeric", month: "numeric" });

export default async function SupplierMarket() {
  const session = await requireRole("SUPPLIER");
  const supplier = await supplierForUser(session.userId);
  const now = new Date();
  const rows = await supplierMarket(supplier.id, now);
  const ranked = rows.filter((r) => r.position);
  const count = (band: MarketBand) => ranked.filter((r) => r.position!.band === band).length;
  // הרחוקים קודם: שם יש הכי הרבה מה לעשות
  const order = (r: (typeof rows)[number]) => (r.position ? -MARKET_BANDS.indexOf(r.position.band) : 1);
  const sorted = [...rows].sort((a, b) => order(a) - order(b));

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">מיקום מול השוק</h1>
        <p className="text-sm text-muted">
          לכל מוצר: האם המחיר שלכם בין {TOP_CHEAPEST} הזולים באזור, וכמה בערך צריך להוריד כדי להגיע לרמת המחיר הממוצעת שלהם. לפי
          המחירון הבסיסי וללא מע״מ. לא מוצגים שמות, מחירים או דירוג של ספקים אחרים, ומוצר שמוכרים פחות מ-
          {MIN_SUPPLIERS} ספקים לא מדורג.
        </p>
        <p className="mt-1 text-sm text-muted">
          המיקום מתעדכן פעם בשבוע, ביום ראשון. שינוי מחיר שתעשו היום יופיע כאן בעדכון הבא, {dayLabel(nextMarketUpdate(now))}.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {MARKET_BANDS.map((band) => (
          <div key={band} className="rounded-lg border border-border bg-surface p-4">
            <p className="text-sm text-muted">{MARKET_BAND_LABEL[band]}</p>
            <p className="text-2xl font-bold">{count(band)}</p>
            <p className="text-xs text-muted">מוצרים</p>
          </div>
        ))}
      </div>

      <section className="rounded-lg border border-border bg-surface p-5">
        <h2 className="mb-1 font-semibold">המוצרים שלכם</h2>
        <p className="mb-3 text-sm text-muted">
          מסעדות רואות בהשוואה קודם את הזולים. מוצר שרחוק מהזולים כמעט לא ייבחר, ושווה לבדוק אותו קודם.
        </p>
        {rows.length === 0 ? (
          <p className="text-sm text-muted">עדיין אין לכם מוצרים עם מחיר פעיל.</p>
        ) : (
          <ul className="divide-y divide-border">
            {sorted.map((r) => (
              <li key={r.offerId} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="font-medium">{r.productName}</p>
                  <p className="text-sm text-muted">
                    {r.category} · המחיר שלכם {shekels(r.ownAgorot, 2)} ל{r.unitLabel}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-3 text-sm">
                  {r.position ? (
                    <>
                      <span className={`rounded-full px-2 py-0.5 ${BAND_STYLE[r.position.band]}`}>
                        {MARKET_BAND_LABEL[r.position.band]}
                      </span>
                      <span className="text-muted">{MARKET_BAND_HINT[r.position.band]}</span>
                    </>
                  ) : (
                    <span className="text-muted">אין דירוג למוצר הזה</span>
                  )}
                  <Link href={`/supplier/products/${r.offerId}/edit`} className="text-accent-text hover:underline">
                    עדכון מחיר
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
