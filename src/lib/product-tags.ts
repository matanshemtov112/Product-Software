import { tokens } from "@/lib/search";

/** אחסון: שדה במוצר במקום קטגוריית "קפואים" (2026-12-19) */
export const STORAGE_OPTIONS = [
  { value: "DRY", label: "יבש" },
  { value: "CHILLED", label: "מקורר" },
  { value: "FROZEN", label: "קפוא" },
] as const;
export type StorageValue = (typeof STORAGE_OPTIONS)[number]["value"];

export const STORAGE_LABEL: Record<StorageValue, string> = {
  DRY: "יבש",
  CHILLED: "מקורר",
  FROZEN: "קפוא",
};

/** מילים שהחיפוש מוצא לפיהן כל סוג אחסון ("קפואים" מביא את כל הקפואים, מכל המחלקות) */
export const STORAGE_SEARCH_WORDS: Record<StorageValue, string[]> = {
  DRY: ["יבש"],
  CHILLED: ["מקורר", "מצונן"],
  FROZEN: ["קפוא", "קפואים"],
};

/** תגיות קבועות למוצר. רשימה סגורה כדי שלא ייווצרו כפילויות ("טבעוני"/"טבעונית") */
export const PRODUCT_TAGS = [
  "טבעוני",
  "ללא גלוטן",
  "אורגני",
  "מטבח אסייתי",
  "מטבח איטלקי",
] as const;

export function cleanTags(values: string[]): string[] {
  return PRODUCT_TAGS.filter((t) => values.includes(t));
}

/**
 * מילים שמכוונות לתת-קטגוריה, כשאין מוצר דומה בקטלוג. ההתאמה הארוכה ביותר מנצחת,
 * כך ש"חלב סויה" הולך לתחליפי חלב ולא לחלב ושמנת.
 */
export const CATEGORY_KEYWORDS: Record<string, string[]> = {
  "ירקות פרי": [
    "עגבניה",
    "מלפפון",
    "פלפל",
    "חציל",
    "קישוא",
    "אבוקדו",
    "אפונה",
    "כרובית",
  ],
  "ירוקים ועשבי תיבול": [
    "חסה",
    "כוסברה",
    "פטרוזיליה",
    "נענע",
    "שמיר",
    "בזיליקום",
    "תרד",
    "נבטים",
    "רוקט",
  ],
  "ירקות שורש": [
    "תפוחי אדמה",
    "תפוח אדמה",
    "בצל",
    "גזר",
    "בטטה",
    "סלק",
    "שום",
    "כרוב",
  ],
  פטריות: ["פטריות", "שמפיניון", "פורטובלו"],
  פירות: [
    "לימון",
    "תפוח",
    "בננה",
    "תפוז",
    "ענבים",
    "אבטיח",
    "תות",
    "מנגו",
    "אננס",
  ],
  "ירקות חתוכים ומוכנים": ["חתוך", "קלוף", "שעועית ירוקה", "ברוקולי"],
  "ירקות קפואים": ["אדממה", "ירקות קפואים"],
  "פירות קפואים": ["פירות קפואים"],
  "צ׳יפס ותפוחי אדמה": ["ציפס", "פריט", "פרייז", "תפוחי אדמה קפואים"],
  "בצקים ומאפים קפואים": ["בצק קפוא", "בורקס קפוא"],
  בקר: ["בקר", "אנטריקוט", "אסאדו", "טחון", "צלעות"],
  "עוף והודו": ["עוף", "הודו", "שניצל", "כנפיים", "שוקיים", "פרגית"],
  טלה: ["טלה", "כבש"],
  "נקניקים ומעובדים": ["נקניק", "פסטרמה", "סלמי", "קבב", "המבורגר"],
  דגים: ["דג", "סלמון", "אמנון", "דניס", "לברק", "טונה"],
  "פירות ים": ["שרימפס", "קלמרי", "מולים"],
  "מעושנים ומלוחים": ["מעושן", "הרינג"],
  "חלב ושמנת": ["חלב", "שמנת", "יוגורט"],
  גבינות: ["גבינה", "מוצרלה", "פרמזן", "צפתית", "בולגרית", "קוטג"],
  "חמאה ומרגרינה": ["חמאה", "מרגרינה"],
  ביצים: ["ביצים", "ביצה"],
  "תחליפי חלב": ["חלב סויה", "חלב שקדים", "חלב שיבולת"],
  "קמח ואפייה": ["קמח", "שמרים", "אבקת אפיה", "פירורי לחם"],
  "אורז, קטניות ודגנים": [
    "אורז",
    "עדשים",
    "חומוס",
    "בורגול",
    "קינואה",
    "קוסקוס",
    "פתיתים",
  ],
  "פסטה ואטריות": ["פסטה", "ספגטי", "פנה", "אטריות", "לזניה"],
  "סוכר ומלח": ["סוכר", "מלח"],
  "אגוזים ופירות יבשים": ["אגוזי", "שקדים", "בוטנים", "צימוקים", "תמרים"],
  "שימורים וכבושים": ["שימורים", "תירס", "רסק", "זיתים", "מלפפון חמוץ", "כבוש"],
  שמנים: ["שמן"],
  רטבים: ["רוטב", "קטשופ", "מיונז", "חרדל", "סרירצה"],
  "ממרחים וטחינה": ["טחינה", "ממרח", "חמאת בוטנים", "ריבה", "דבש", "חלבה"],
  תבלינים: ["תבלין", "פפריקה", "כמון", "כורכום", "פלפל שחור"],
  "חומץ ומיץ לימון": ["חומץ", "מיץ לימון"],
  "לחמים ולחמניות": ["לחם", "לחמניות", "פיתה", "באגט", "בריוש"],
  בצקים: ["בצק", "בורקס", "מלאווח"],
  "עוגות וקינוחים": ["עוגה", "עוגיות", "קינוח", "גלידה"],
  קרים: ["שתיה", "מים", "סודה", "קולה", "מיץ", "פחית"],
  "קפה ותה": ["קפה", "תה", "אספרסו"],
  אלכוהול: ["וודקה", "גין", "יין", "בירה", "ויסקי", "ערק"],
  "כלים חד-פעמיים": ["צלחות", "כוסות", "סכום", "מפיות", "קשיות"],
  "קופסאות ואריזות": [
    "קופסה",
    "קופסת",
    "קופסא",
    "מגש",
    "תבנית אלומיניום",
    "שקית",
    "טייק אווי",
    "bio",
  ],
  "נייר וניילון": ["ניילון", "נייר אפיה", "רדיד", "נצמד"],
  "חומרי ניקוי": [
    "ניקוי",
    "מנקה",
    "אקונומיקה",
    "סבון כלים",
    "משחת כלים",
    "מסיר שומנים",
  ],
  "כפפות והיגיינה": ["כפפות", "כובע", "סינר"],
  "סבון ומגבות נייר": ["סבון ידיים", "מגבות נייר", "נייר טואלט"],
  "כלי מטבח": ["סיר", "מחבת", "סכין", "קרש חיתוך"],
  "ציוד הגשה": ["מגש הגשה", "קערת הגשה"],
  מכשירים: ["מכשיר", "מיקסר", "בלנדר", "תנור"],
};

/** מילים שלא אומרות מה המוצר (אחסון, אריזה, מידה), ולכן לא נחשבות בהשוואה למוצר דומה */
const NOISE = new Set(
  tokens(
    "קפוא קפואים טרי טריים מקורר ארוז פח ליטר קילו גרם יחידה שק קרטון מארז",
  ),
);

/** מילה קצרה חייבת להתאים במלואה; ארוכה יכולה להיות תחילת מילה (כמו בחיפוש) */
const tokenMatches = (q: string, t: string) =>
  q.length <= 3 ? t === q : t.startsWith(q);

/** כמה אותיות מ-phrase נמצאות בשם (0 אם לא כל המילים שלו נמצאות) */
function phraseScore(nameTokens: string[], phrase: string): number {
  const words = tokens(phrase);
  if (
    !words.length ||
    !words.every((w) => nameTokens.some((t) => tokenMatches(w, t)))
  )
    return 0;
  return words.join("").length;
}

/** מוצר קפוא מפירות, ירקות או מאפים עובר לתת-הקטגוריה המקבילה במחלקת הקפואים */
const FROZEN_TWIN: Record<string, string> = {
  "ירקות פרי": "ירקות קפואים",
  "ירוקים ועשבי תיבול": "ירקות קפואים",
  "ירקות שורש": "ירקות קפואים",
  פטריות: "ירקות קפואים",
  "ירקות חתוכים ומוכנים": "ירקות קפואים",
  פירות: "פירות קפואים",
  "לחמים ולחמניות": "בצקים ומאפים קפואים",
  בצקים: "בצקים ומאפים קפואים",
  "עוגות וקינוחים": "בצקים ומאפים קפואים",
};

/** הסוג הכי מתאים לשם, בלי מעבר לתאום הקפוא */
function bestCategory(
  name: string,
  catalog: { name: string; categoryId: string }[],
  categories: { id: string; name: string }[],
): string | null {
  const nameTokens = tokens(name).filter((t) => !NOISE.has(t));
  if (!nameTokens.length) return null;
  const allowed = new Set(categories.map((c) => c.id));
  let best: { id: string; score: number } | null = null;
  const consider = (id: string | undefined, score: number) => {
    if (id && allowed.has(id) && score > 0 && (!best || score > best.score))
      best = { id, score };
  };
  for (const p of catalog) consider(p.categoryId, similarity(nameTokens, p.name));
  for (const c of categories) {
    for (const k of CATEGORY_KEYWORDS[c.name] ?? []) {
      // מילת מפתח באותו אורך כמו מוצר דומה מנצחת: היא נבחרה בכוונה לסוג הזה
      const score = phraseScore(nameTokens, k);
      if (score > 0) consider(c.id, score + 0.5);
    }
  }
  return (best as { id: string } | null)?.id ?? null;
}

/** כמה אותיות במילים משותפות (3 אותיות ומעלה) בין השם למוצר קיים */
function similarity(nameTokens: string[], productName: string): number {
  return tokens(productName)
    .filter(
      (w) =>
        w.length >= 3 &&
        !NOISE.has(w) &&
        nameTokens.some((t) => tokenMatches(w, t)),
    )
    .join("").length;
}

/**
 * הצעת סוג למוצר חדש לפי השם שלו: מוצר דומה בקטלוג (מילים משותפות), או מילת מפתח של תת-קטגוריה.
 * מחזיר את המזהה, או null כשאין הצעה. categories: שם → מזהה של הסוגים שמותר לבחור.
 */
export function suggestCategory(
  name: string,
  catalog: { name: string; categoryId: string }[],
  categories: { id: string; name: string }[],
): string | null {
  const found = bestCategory(name, catalog, categories);
  if (!found || !suggestStorage(name)) return found;
  // "מנגו קפוא" → פירות קפואים, כשהסוג הזה מותר לספק
  const foundName = categories.find((c) => c.id === found)?.name ?? "";
  const twin = categories.find((c) => c.name === FROZEN_TWIN[foundName]);
  return twin?.id ?? found;
}

/** מוצר בקטלוג של כל הספקים: איפה הוא נמצא, איך שומרים אותו ומי מוכר אותו */
export interface MarketProduct {
  name: string;
  categoryId: string;
  storage: StorageValue | null;
  /** מספרי הספקים שמוכרים אותו (מספור פנימי של הדף, לא מזהים) */
  suppliers: number[];
}

/** סוג מוצר שאפשר לשייך אליו, עם המחלקה שלו */
export interface CategoryPlace {
  id: string;
  name: string;
  department: string;
}

export interface FrozenChoiceOption {
  id: string;
  name: string;
  department: string;
  /** כמה ספקים כבר מוכרים מוצר קפוא דומה בסוג הזה */
  suppliers: number;
  recommended: boolean;
}

/**
 * מוצר קפוא שיכול להתאים לשתי מחלקות ("מנגו קפוא": פירות או קפואים; "חזה עוף קפוא": עוף או קפואים).
 * הכלל של המערכת: פירות, ירקות ומאפים קפואים עוברים למחלקת קפואים; בשר, דגים וכל השאר נשארים
 * במחלקה שלהם ומסומנים "קפוא". נתוני הספקים גוברים על הכלל רק כשרוב ברור (3 ספקים ומעלה, פי 2) שם
 * מוצרים קפואים דומים בסוג השני. null כשהמוצר לא קפוא או שאין לו סוג מתאים.
 */
export function frozenCategoryChoice(
  name: string,
  market: MarketProduct[],
  places: CategoryPlace[],
): { options: FrozenChoiceOption[]; byData: boolean } | null {
  if (!suggestStorage(name)) return null;
  const frozenDept = new Set(
    places.filter((p) => p.department === "קפואים").map((p) => p.id),
  );
  // הסוג "הטרי" של המוצר, לפי מה שהוא (מנגו → פירות), בלי מחלקת הקפואים
  const freshPlaces = places.filter((p) => !frozenDept.has(p.id));
  const freshMarket = market.filter((m) => !frozenDept.has(m.categoryId));
  const freshId = bestCategory(name, freshMarket, freshPlaces);
  // אין התאמה בצד הטרי (צ׳יפס): יש רק מקום אחד, אין דילמה
  if (!freshId) return null;
  const fresh = places.find((p) => p.id === freshId)!;
  const twin = places.find((p) => p.name === FROZEN_TWIN[fresh.name]);

  const nameTokens = tokens(name).filter((t) => !NOISE.has(t));
  // ספקים שמוכרים מוצר קפוא דומה בכל סוג
  const frozenSimilar = market.filter(
    (m) =>
      (m.storage === "FROZEN" || frozenDept.has(m.categoryId) ||
        Boolean(suggestStorage(m.name))) &&
      similarity(nameTokens, m.name) > 0,
  );
  const count = (id: string) =>
    new Set(
      frozenSimilar.filter((m) => m.categoryId === id).flatMap((m) => m.suppliers),
    ).size;

  const ruleId = twin?.id ?? fresh.id;
  const candidates = twin ? [twin, fresh] : [fresh];
  const counts = new Map(candidates.map((c) => [c.id, count(c.id)]));
  let recommended = ruleId;
  let byData = false;
  for (const c of candidates) {
    const n = counts.get(c.id)!;
    if (c.id !== ruleId && n >= 3 && n > 2 * counts.get(ruleId)!) {
      recommended = c.id;
      byData = true;
    }
  }
  return {
    byData,
    options: candidates
      .map((c) => ({
        ...c,
        suppliers: counts.get(c.id)!,
        recommended: c.id === recommended,
      }))
      .sort((a, b) => Number(b.recommended) - Number(a.recommended)),
  };
}

/** אחסון מוצע לפי השם: "קפוא" בשם = קפוא */
export function suggestStorage(name: string): StorageValue | null {
  return tokens(name).some((t) => t.startsWith("קפוא")) ? "FROZEN" : null;
}
