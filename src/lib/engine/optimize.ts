import type {
  BasketLine,
  EngineOptions,
  EngineResult,
  Offer,
  Plan,
  Preference,
  NextTier,
  PricedLine,
  SupplierInput,
  SupplierShare,
  TierPrice,
} from "./types";
import { applyQuantityDeal } from "./quantity-deal";
import { promiseFactor } from "@/lib/ratings/promises";
import { tierRangeLabel } from "@/lib/supplier/tiers";

/** השוואת מותגים בלי רווחים, גרשיים ואותיות גדולות: "סוגת" = " סוגת " */
export function sameBrand(a: string | undefined | null, b: string | undefined | null): boolean {
  const key = (x: string) =>
    x
      .toLowerCase()
      .replace(/["'׳״`]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  return Boolean(a && b && key(a) === key(b));
}

export const PREFERENCE_WEIGHTS: Record<Preference, { price: number; service: number; reliability: number }> = {
  PRICE: { price: 1, service: 0, reliability: 0 },
  BALANCED: { price: 0.6, service: 0.2, reliability: 0.2 },
  SERVICE: { price: 0.4, service: 0.3, reliability: 0.3 },
};

/** קנס על כל ספק נוסף בצירוף: עוד קבלה, עוד חשבונית */
export const EXTRA_SUPPLIER_PENALTY = 0.02;

const MAX_TIER_ITERATIONS = 10;

/** מעל מספר זה של ספקים רלוונטיים בודקים רק את המבטיחים ביותר, כדי שהחישוב יישאר מתחת לשנייה */
const MAX_CANDIDATES = 20;

/** הכמות לחיוב: לפחות המינימום, מעוגלת כלפי מעלה לגודל האריזה */
export function billedQuantity(offer: Offer, quantity: number): number {
  const wanted = Math.max(quantity, offer.minQuantity ?? 0);
  if (offer.packSize <= 0) return wanted;
  const packs = Math.ceil(wanted / offer.packSize - 1e-9);
  return Math.round(packs * offer.packSize * 1000) / 1000;
}

/** המחיר במדרגה, או במדרגה הנמוכה הקרובה שיש לה מחיר */
export function priceAtTier(supplier: SupplierInput, offer: Offer, tierIndex: number): TierPrice | null {
  for (let i = tierIndex; i >= 0; i--) {
    const price = offer.prices[supplier.tiers[i].id];
    if (price) return price;
  }
  return null;
}

interface Prepared {
  supplier: SupplierInput;
  /** אספקות בחודש, לבדיקת מבצעי כמות לפי הזמנה */
  deliveries: number;
  /** האריזות של כל מוצר אצל הספק (ספק יכול למכור מוצר בכמה גדלי אריזה) */
  offers: Map<string, Offer[]>;
  /** מחיר השורה לפי מוצר ומדרגה; מחושב פעם אחת לכל ריצה */
  cache: Map<string, (PricedLine | null)[]>;
}

function prepare(supplier: SupplierInput, deliveries = 1): Prepared {
  const tiers = [...supplier.tiers].sort((a, b) => a.minMonthlyAgorot - b.minMonthlyAgorot);
  const sorted = { ...supplier, tiers };
  return {
    supplier: sorted,
    deliveries,
    offers: supplier.offers.reduce(
      (m, o) => m.set(o.productId, [...(m.get(o.productId) ?? []), o]),
      new Map<string, Offer[]>(),
    ),
    cache: new Map(),
  };
}

function lineAt(p: Prepared, line: BasketLine, tierIndex: number): PricedLine | null {
  let perTier = p.cache.get(line.productId);
  if (!perTier) {
    perTier = p.supplier.tiers.map((_, t) => priceLine(p, line, t));
    p.cache.set(line.productId, perTier);
  }
  return perTier[tierIndex] ?? null;
}

function priceLine(p: Prepared, line: BasketLine, tierIndex: number): PricedLine | null {
  if (line.excludedSupplierIds?.includes(p.supplier.id)) return null;
  // לקוח שביקש מותג מסוים: רק האריזות של אותו מותג נחשבות כאותו מוצר
  const packs = (p.offers.get(line.productId) ?? [])
    .filter((offer) => !line.brand || sameBrand(offer.brand, line.brand))
    .map((offer) => packLine(p, line, offer, tierIndex))
    .filter((x): x is PricedLine => x !== null);
  if (packs.length === 0) return null;
  // כמה אריזות לאותו מוצר: האריזה שיוצאת הכי זולה לכמות של הלקוח (אחרי עיגול לאריזות ומבצעים)
  const [best, ...rest] = [...packs].sort(
    (a, b) => a.lineTotalAgorot - b.lineTotalAgorot || a.unitPriceAgorot - b.unitPriceAgorot,
  );
  if (rest.length === 0) return best;
  return {
    ...best,
    otherPacks: rest.map((o) => ({
      offerId: o.offerId,
      packLabel: o.packLabel,
      packSize: o.packSize ?? 0,
      unitPriceAgorot: o.unitPriceAgorot,
    })),
  };
}

function packLine(p: Prepared, line: BasketLine, offer: Offer, tierIndex: number): PricedLine | null {
  const price = priceAtTier(p.supplier, offer, tierIndex);
  if (!price) return null;
  const billed = billedQuantity(offer, line.quantity);
  const deal = applyQuantityDeal(price.unitPriceAgorot, offer.quantityDeal, billed, p.deliveries);
  const unitPriceAgorot = deal?.unitPriceAgorot ?? price.unitPriceAgorot;
  // רק מחיר רגיל אמיתי שהספק מגדיר, אף פעם לא מחיר "מקורי" מומצא
  const regular = price.regularAgorot ?? (deal?.applied ? price.unitPriceAgorot : undefined);
  // מחיר לאריזה כפי שהספק הזין: הסכום הוא מספר האריזות כפול המחיר לאריזה, בלי סטייה של עיגול המחיר ליחידה
  const exactPack = !deal?.applied && price.packAgorot != null && offer.packSize > 0 ? price.packAgorot : undefined;
  const lineTotalAgorot =
    exactPack !== undefined ? Math.round((billed / offer.packSize) * exactPack) : Math.round(billed * unitPriceAgorot);
  return {
    productId: line.productId,
    productName: line.productName,
    ...(offer.offerId ? { offerId: offer.offerId } : {}),
    ...(offer.packLabel ? { packLabel: offer.packLabel } : {}),
    packSize: offer.packSize,
    ...(offer.brand ? { brand: offer.brand } : {}),
    ...(offer.changeNote ? { changeNote: offer.changeNote } : {}),
    quantity: line.quantity,
    billedQuantity: billed,
    unitPriceAgorot,
    ...(exactPack !== undefined ? { packAgorot: exactPack } : {}),
    lineTotalAgorot,
    ...(deal && offer.quantityDeal
      ? {
          deal: {
            ...offer.quantityDeal,
            applied: deal.applied,
            perOrder: deal.perOrder,
            missingPerOrder: deal.missingPerOrder,
          },
        }
      : {}),
    priceKind: price.kind,
    priceUpdatedAt: price.updatedAt,
    priceValidTo: price.validTo,
    ...(regular !== undefined && regular > unitPriceAgorot ? { regularUnitAgorot: regular } : {}),
  };
}

/**
 * המחיר של שורה אחת אצל ספק במדרגה בשם נתון (או המדרגה הראשונה), לחישוב חלופות מחוץ לתוכנית.
 * null אם הספק לא מוכר את המוצר (או לא במותג שהשורה מבקשת).
 */
export function priceLineAt(
  supplier: SupplierInput,
  line: BasketLine,
  tierName?: string,
  deliveries = 1,
): PricedLine | null {
  const p = prepare(supplier, deliveries);
  const index = Math.max(
    0,
    p.supplier.tiers.findIndex((t) => t.name === tierName),
  );
  if (p.supplier.tiers.length === 0) return null;
  return priceLine(p, line, index);
}

/**
 * המדרגה הגבוהה ביותר שההיקף אצל הספק, לפי מחירי אותה מדרגה, עומד בסף שלה.
 * scale מגדיל את ההיקף כשהלקוח הצהיר על היקף רכש חודשי גדול מהסל (ראו volumeScale).
 */
function tierFor(p: Prepared, lines: BasketLine[], scale = 1): number {
  for (let t = p.supplier.tiers.length - 1; t > 0; t--) {
    let spend = 0;
    for (const line of lines) spend += lineAt(p, line, t)?.lineTotalAgorot ?? 0;
    if (spend * scale >= p.supplier.tiers[t].minMonthlyAgorot) return t;
  }
  return 0;
}

/** הטווח של המדרגה שהלקוח קיבל, ומה ייתן לו המעבר למדרגה הבאה */
function tierInfo(
  p: Prepared,
  lines: BasketLine[],
  tierIndex: number,
  productsAgorot: number,
  scale: number,
): { tierRange?: string; nextTier?: NextTier } {
  const tiers = p.supplier.tiers;
  if (tiers.length <= 1) return {};
  const starts = tiers.map((t) => t.minMonthlyAgorot / 100);
  const tierRange = tierRangeLabel(starts, tierIndex);
  const next = tierIndex + 1;
  if (next >= tiers.length) return { tierRange };
  let nextTotal = 0;
  for (const line of lines) {
    const priced = lineAt(p, line, next);
    if (!priced) return { tierRange };
    nextTotal += priced.lineTotalAgorot;
  }
  const savingAgorot = productsAgorot - nextTotal;
  // ההיקף נמדד כמו בקביעת המדרגה: הסל לפי מחירי המדרגה, כפול היקף הקנייה שהלקוח הצהיר
  const missingAgorot = Math.max(0, tiers[next].minMonthlyAgorot - Math.round(nextTotal * scale));
  if (savingAgorot <= 0 || missingAgorot <= 0) return { tierRange };
  return { tierRange, nextTier: { range: tierRangeLabel(starts, next), missingAgorot, savingAgorot } };
}

interface Assignment {
  bySupplier: Map<string, BasketLine[]>;
  missing: string[];
}

function assign(
  subset: Prepared[],
  lines: BasketLine[],
  tiers: Map<string, number>,
  forced: Map<string, string>,
): Assignment {
  const bySupplier = new Map<string, BasketLine[]>(subset.map((p) => [p.supplier.id, []]));
  const missing: string[] = [];
  for (const line of lines) {
    const forcedId = forced.get(line.productId);
    let best: { id: string; cost: number } | null = null;
    for (const p of subset) {
      if (forcedId && p.supplier.id !== forcedId) continue;
      const priced = lineAt(p, line, tiers.get(p.supplier.id)!);
      if (priced && (!best || priced.lineTotalAgorot < best.cost)) {
        best = { id: p.supplier.id, cost: priced.lineTotalAgorot };
      }
    }
    if (best) bySupplier.get(best.id)!.push(line);
    else missing.push(line.productId);
  }
  return { bySupplier, missing };
}

/** מחשב את התוכנית לצירוף ספקים אחד, או null אם הצירוף לא אפשרי */
function evaluateSubset(subset: Prepared[], lines: BasketLine[], opts: EngineOptions): Plan | null {
  const deliveries = Math.max(1, opts.deliveriesPerMonth);
  const scale = Math.max(1, opts.volumeScale ?? 1);
  const forced = new Map<string, string>();

  for (let guard = 0; guard <= lines.length; guard++) {
    // קביעת מדרגות: חוזרים עד שהשיבוץ והמדרגות מתייצבים
    let tiers = new Map(subset.map((p) => [p.supplier.id, 0]));
    let assignment = assign(subset, lines, tiers, forced);
    for (let i = 0; i < MAX_TIER_ITERATIONS; i++) {
      const next = new Map(
        subset.map((p) => [p.supplier.id, tierFor(p, assignment.bySupplier.get(p.supplier.id)!, scale)]),
      );
      if ([...next].every(([id, t]) => tiers.get(id) === t)) break;
      tiers = next;
      assignment = assign(subset, lines, tiers, forced);
    }
    // שיבוץ מחדש יכול להוריד ספק מתחת לסף המדרגה שלו; מורידים מדרגה עד שזה תקין
    for (const p of subset) {
      const own = assignment.bySupplier.get(p.supplier.id)!;
      tiers.set(p.supplier.id, Math.min(tiers.get(p.supplier.id)!, tierFor(p, own, scale)));
    }

    const shares: SupplierShare[] = [];
    let violator: Prepared | null = null;
    for (const p of subset) {
      const own = assignment.bySupplier.get(p.supplier.id)!;
      if (own.length === 0) return null; // צירוף קטן יותר כבר מכסה את המקרה
      const tierIndex = tiers.get(p.supplier.id)!;
      const priced = own.map((l) => lineAt(p, l, tierIndex)!);
      const productsAgorot = priced.reduce((s, l) => s + l.lineTotalAgorot, 0);
      const perDelivery = productsAgorot / deliveries;
      if (perDelivery < p.supplier.minOrderAgorot) {
        violator = p;
        break;
      }
      const { feeAgorot, freeAboveAgorot } = p.supplier.delivery;
      const free = freeAboveAgorot !== null && perDelivery >= freeAboveAgorot;
      const deliveryAgorot = free ? 0 : feeAgorot * deliveries;
      shares.push({
        supplierId: p.supplier.id,
        supplierName: p.supplier.name,
        tierName: p.supplier.tiers[tierIndex]?.name ?? "",
        ...tierInfo(p, own, tierIndex, productsAgorot, scale),
        lines: priced,
        productsAgorot,
        deliveryAgorot,
        totalAgorot: productsAgorot + deliveryAgorot,
      });
    }

    if (!violator) {
      const productsAgorot = shares.reduce((s, x) => s + x.productsAgorot, 0);
      const deliveryAgorot = shares.reduce((s, x) => s + x.deliveryAgorot, 0);
      return {
        suppliers: shares,
        productsAgorot,
        deliveryAgorot,
        totalAgorot: productsAgorot + deliveryAgorot,
        missingProductIds: assignment.missing,
        score: 0,
        explanation: [],
      };
    }

    // ספק מתחת למינימום הזמנה: מעבירים אליו את הפריט שההעברה שלו הכי זולה
    const v: Prepared = violator;
    let cheapest: { productId: string; delta: number } | null = null;
    for (const p of subset) {
      if (p === v) continue;
      for (const line of assignment.bySupplier.get(p.supplier.id)!) {
        if (forced.has(line.productId)) continue;
        const here = lineAt(v, line, tiers.get(v.supplier.id)!);
        const there = lineAt(p, line, tiers.get(p.supplier.id)!);
        if (!here || !there) continue;
        const delta = here.lineTotalAgorot - there.lineTotalAgorot;
        if (!cheapest || delta < cheapest.delta) cheapest = { productId: line.productId, delta };
      }
    }
    if (!cheapest) return null;
    forced.set(cheapest.productId, v.supplier.id);
  }
  return null;
}

/**
 * מדרג ספקים לפי כמה מהסל הם מכסים ובאיזה מחיר יחסית לזול ביותר,
 * ומשאיר את המובילים. ספק שמכסה פריט שאיש אחר לא מכסה נשאר תמיד.
 */
function shortlist(candidates: Prepared[], lines: BasketLine[], limit: number): Prepared[] {
  if (candidates.length <= limit) return candidates;
  const top = (p: Prepared) => p.supplier.tiers.length - 1;
  const best = new Map<string, number>();
  const sellers = new Map<string, number>();
  for (const line of lines) {
    for (const p of candidates) {
      const priced = lineAt(p, line, top(p));
      if (!priced) continue;
      sellers.set(line.productId, (sellers.get(line.productId) ?? 0) + 1);
      const b = best.get(line.productId);
      if (b === undefined || priced.lineTotalAgorot < b) best.set(line.productId, priced.lineTotalAgorot);
    }
  }
  const ranked = candidates.map((p) => {
    let value = 0;
    let unique = false;
    for (const line of lines) {
      const priced = lineAt(p, line, top(p));
      if (!priced) continue;
      value += (best.get(line.productId)! || 1) / (priced.lineTotalAgorot || 1);
      if (sellers.get(line.productId) === 1) unique = true;
    }
    return { p, value, unique };
  });
  ranked.sort((a, b) => Number(b.unique) - Number(a.unique) || b.value - a.value);
  return ranked.slice(0, Math.max(limit, ranked.filter((r) => r.unique).length)).map((r) => r.p);
}

function* combinations<T>(items: T[], size: number, start = 0, acc: T[] = []): Generator<T[]> {
  if (acc.length === size) {
    yield acc;
    return;
  }
  for (let i = start; i < items.length; i++) yield* combinations(items, size, i + 1, [...acc, items[i]]);
}

function weighted(plan: Plan, value: (s: SupplierInput) => number, byId: Map<string, SupplierInput>): number {
  const total = plan.productsAgorot || 1;
  return plan.suppliers.reduce((sum, s) => sum + value(byId.get(s.supplierId)!) * (s.productsAgorot / total), 0);
}

const shekel = (agorot: number) => `₪${(agorot / 100).toLocaleString("he-IL", { maximumFractionDigits: 0 })}`;

/** הציון של כל צירוף בלי תשובות הלקוחות, כדי לדעת אם הן שינו את ההמלצה ולומר את זה ללקוח */
const scoreWithoutPromises = new WeakMap<Plan, number>();

function scoreAndExplain(plan: Plan, minCost: number, opts: EngineOptions, byId: Map<string, SupplierInput>): void {
  const w = PREFERENCE_WEIGHTS[opts.preference];
  const neutral = opts.neutralRating ?? 4;
  const rating = weighted(plan, (s) => s.rating ?? neutral, byId);
  // תשובות "הספק עמד במה שהבטיח?" מורידות מעט את האמינות, רק מ-5 תשובות (promiseFactor)
  const reliability = weighted(plan, (s) => s.reliability * promiseFactor(s.promises), byId);
  const plainReliability = weighted(plan, (s) => s.reliability, byId);
  const base =
    w.price * (minCost / plan.totalAgorot) +
    w.service * (rating / 5) -
    EXTRA_SUPPLIER_PENALTY * (plan.suppliers.length - 1);
  plan.score = base + w.reliability * reliability;
  scoreWithoutPromises.set(plan, base + w.reliability * plainReliability);

  const names = plan.suppliers.map((s) => s.supplierName).join(", ");
  plan.explanation = [
    `${plan.suppliers.length === 1 ? "ספק" : "ספקים"}: ${names}`,
    plan.deliveryAgorot
      ? `מוצרים ${shekel(plan.productsAgorot)}, משלוחים ${shekel(plan.deliveryAgorot)}, סה״כ ${shekel(plan.totalAgorot)} לחודש`
      : `סה״כ ${shekel(plan.totalAgorot)} לחודש, משלוח חינם`,
    // בלי דירוגים אמיתיים (הביקורות הישנות כבויות) לא מציגים את הדירוג הניטרלי כאילו נמדד
    plan.suppliers.some((s) => byId.get(s.supplierId)!.rating !== null)
      ? `דירוג משוקלל ${rating.toFixed(1)}/5, אמינות ${Math.round(reliability * 100)}%`
      : `אמינות ${Math.round(reliability * 100)}%`,
  ];
  const gap = plan.totalAgorot - minCost;
  if (gap > 0) plan.explanation.push(`יקר ב-${shekel(gap)} מהאפשרות הזולה ביותר`);
  const promos = plan.suppliers.flatMap((s) => s.lines).filter((l) => l.priceKind === "PROMOTION").length;
  if (promos > 0) plan.explanation.push(`${promos} פריטים במחיר מבצע`);
  if (plan.missingProductIds.length > 0) plan.explanation.push(`חסרים ${plan.missingProductIds.length} פריטים`);
}

function pickBest(plans: Plan[], better: (a: Plan, b: Plan) => boolean): Plan | null {
  let best: Plan | null = null;
  for (const p of plans) if (!best || better(p, best)) best = p;
  return best;
}

export function optimizeBasket(lines: BasketLine[], suppliers: SupplierInput[], opts: EngineOptions): EngineResult {
  const empty: EngineResult = {
    lowestCost: null,
    singleSupplier: null,
    recommended: null,
    monthlySavingsAgorot: null,
    annualSavingsAgorot: null,
    evaluatedCombinations: 0,
  };
  const wanted = lines.filter((l) => l.quantity > 0);
  if (wanted.length === 0) return empty;

  const ids = new Set(wanted.map((l) => l.productId));
  const eligible = shortlist(
    suppliers
      .map((s) => prepare(s, opts.deliveriesPerMonth))
      .filter((p) => [...p.offers.keys()].some((id) => ids.has(id))),
    wanted,
    opts.maxCandidates ?? MAX_CANDIDATES,
  );
  const byId = new Map(suppliers.map((s) => [s.id, s]));
  const maxSize = Math.min(opts.maxSuppliers ?? 4, eligible.length);

  const plans: Plan[] = [];
  let evaluated = 0;
  for (let size = 1; size <= maxSize; size++) {
    for (const subset of combinations(eligible, size)) {
      evaluated++;
      const plan = evaluateSubset(subset, wanted, opts);
      if (plan) plans.push(plan);
    }
  }
  if (plans.length === 0) return { ...empty, evaluatedCombinations: evaluated };

  // משווים קודם תוכניות שמכסות את כל הסל; אם אין כאלה, את אלה שחסר בהן הכי מעט
  const fewestMissing = Math.min(...plans.map((p) => p.missingProductIds.length));
  const comparable = plans.filter((p) => p.missingProductIds.length === fewestMissing);
  const lowestCost = pickBest(comparable, (a, b) => a.totalAgorot < b.totalAgorot)!;
  for (const p of plans) scoreAndExplain(p, lowestCost.totalAgorot, opts, byId);

  // "מחיר קודם" פירושו תמיד הזול ביותר (סעיף 12 באפיון)
  const recommended = opts.preference === "PRICE" ? lowestCost : pickBest(comparable, (a, b) => a.score > b.score)!;
  if (opts.preference !== "PRICE") {
    const plain = pickBest(comparable, (a, b) => scoreWithoutPromises.get(a)! > scoreWithoutPromises.get(b)!)!;
    if (plain !== recommended) {
      recommended.explanation.push(
        `ההמלצה הושפעה מתשובות לקוחות לשאלה "הספק עמד במה שהבטיח?". בלעדיהן הייתה ההמלצה: ${plain.suppliers.map((s) => s.supplierName).join(", ")}`,
      );
    }
  }
  const singles = plans.filter((p) => p.suppliers.length === 1);
  const singleFewest = singles.length ? Math.min(...singles.map((p) => p.missingProductIds.length)) : 0;
  const singleSupplier = pickBest(
    singles.filter((p) => p.missingProductIds.length === singleFewest),
    (a, b) => a.score > b.score,
  );

  const current = opts.currentCostAgorot ?? null;
  const monthly = current !== null && fewestMissing === 0 ? current - recommended.totalAgorot : null;
  return {
    lowestCost,
    singleSupplier,
    recommended,
    monthlySavingsAgorot: monthly,
    annualSavingsAgorot: monthly === null ? null : monthly * 12,
    evaluatedCombinations: evaluated,
  };
}

/**
 * כמה פעמים היקף הרכש החודשי שהלקוח הצהיר עליו גדול משווי הסל.
 * הסל נחשב מדגם של הרכש: ספק שמקבל חלק מהסל מקבל את אותו חלק מההיקף המוצהר,
 * וזה מה שקובע את מדרגת המחיר אצלו. שווי הסל מוערך לפי המחיר הזול ביותר במדרגה הבסיסית.
 * מחזיר 1 כשאין הצהרה או כשההצהרה קטנה מהסל.
 */
export function volumeScale(lines: BasketLine[], suppliers: SupplierInput[], declaredAgorot: number | null): number {
  if (!declaredAgorot) return 1;
  const prepared = suppliers.map(prepare);
  let value = 0;
  for (const line of lines) {
    if (line.quantity <= 0) continue;
    let cheapest: number | null = null;
    for (const p of prepared) {
      const priced = lineAt(p, line, 0);
      if (priced && (cheapest === null || priced.lineTotalAgorot < cheapest)) cheapest = priced.lineTotalAgorot;
    }
    value += cheapest ?? 0;
  }
  return value > 0 ? Math.max(1, declaredAgorot / value) : 1;
}
