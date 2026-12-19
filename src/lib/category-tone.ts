/**
 * צבע רקע למוצר לפי המחלקה שלו (נבחר עם בעל המוצר, 2026-12-17).
 * הצבעים עצמם במשתני CSS (--cat-*) ב-globals.css, כולל גרסה למצב כהה.
 */
export type CategoryTone =
  | "dry"
  | "oil"
  | "meat"
  | "dairy"
  | "frozen"
  | "produce"
  | "disposable"
  | "cleaning"
  | "other";

const BY_NAME: Record<string, CategoryTone> = {
  // לפי המחלקה הראשית (עץ 2026-12-19); תת-קטגוריה מקבלת את צבע האב
  "יבשים ושימורים": "dry",
  "מאפים ובצקים": "dry",
  "שמנים, רטבים ותבלינים": "oil",
  "בשר ועוף": "meat",
  "דגים ופירות ים": "meat",
  "חלב, ביצים ותחליפים": "dairy",
  "פירות וירקות": "produce",
  "חד-פעמי ואריזות": "disposable",
  "ניקיון והיגיינה": "cleaning",
  קפואים: "frozen",
};

/** המחלקה של קטגוריה: לפי השם שלה, ואם אינו מוכר לפי קטגוריית האב */
export function categoryTone(
  category?: { name: string; parent?: { name: string } | null } | null,
  storage?: "DRY" | "CHILLED" | "FROZEN" | null,
): CategoryTone {
  // מוצר קפוא מקבל את הכחול של הקפואים, מכל מחלקה
  if (storage === "FROZEN") return "frozen";
  if (!category) return "other";
  return (
    BY_NAME[category.name.trim()] ??
    (category.parent ? BY_NAME[category.parent.name.trim()] : undefined) ??
    "other"
  );
}

/** סגנון לרקע של ריבוע מוצר: style={toneStyle(...)} יחד עם המחלקה product-tile */
export function toneStyle(tone: CategoryTone): React.CSSProperties {
  return { ["--tile" as string]: `var(--cat-${tone})` };
}
