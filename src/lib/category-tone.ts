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
  // יבשים ושימורים
  "מוצרים יבשים": "dry",
  "קמח, אורז וסוכר": "dry",
  "שימורים ורטבים": "dry",
  מאפים: "dry",
  קפה: "dry",
  // שמנים ורטבים
  שמנים: "oil",
  "תבלינים ורטבים": "oil",
  // בשר ועוף
  "בשר ועוף": "meat",
  "עוף והודו": "meat",
  "בקר וטלה": "meat",
  "דגים ופירות ים": "meat",
  // חלב וביצים
  "מוצרי חלב": "dairy",
  ביצים: "dairy",
  // קפואים
  קפואים: "frozen",
  // ירקות ופירות
  "פירות וירקות": "produce",
  "ירקות אדמה ושורש": "produce",
  "ירקות פרי": "produce",
  "ירוקים, עשבי תיבול ופטריות": "produce",
  פירות: "produce",
  // חד פעמי
  "חד-פעמי": "disposable",
  "חד פעמי": "disposable",
  אריזות: "disposable",
  // ניקיון
  "חומרי ניקוי": "cleaning",
};

/** המחלקה של קטגוריה: לפי השם שלה, ואם אינו מוכר לפי קטגוריית האב */
export function categoryTone(category?: { name: string; parent?: { name: string } | null } | null): CategoryTone {
  if (!category) return "other";
  return BY_NAME[category.name.trim()] ?? (category.parent ? BY_NAME[category.parent.name.trim()] : undefined) ?? "other";
}

/** סגנון לרקע של ריבוע מוצר: style={toneStyle(...)} יחד עם המחלקה product-tile */
export function toneStyle(tone: CategoryTone): React.CSSProperties {
  return { ["--tile" as string]: `var(--cat-${tone})` };
}
