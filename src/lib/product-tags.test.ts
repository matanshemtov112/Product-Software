import { describe, expect, it } from "vitest";
import { CATEGORY_TREE } from "./category-tree";
import {
  frozenCategoryChoice,
  CATEGORY_KEYWORDS,
  cleanTags,
  suggestCategory,
  suggestStorage,
} from "./product-tags";

const categories = CATEGORY_TREE.flatMap((c) => c.children).map((name) => ({
  id: name,
  name,
}));
const catalog = [
  { name: "שמן קנולה", categoryId: "שמנים" },
  { name: "חלב 3%", categoryId: "חלב ושמנת" },
  { name: "צ׳יפס קפוא", categoryId: "צ׳יפס ותפוחי אדמה" },
];
const suggest = (name: string) => suggestCategory(name, catalog, categories);

describe("suggestCategory", () => {
  it("uses a similar catalog product", () => {
    expect(suggest("שמן קנולה פח 18 ליטר")).toBe("שמנים");
  });
  it("prefers the longest keyword (milk substitute over milk)", () => {
    expect(suggest("חלב סויה 1 ליטר")).toBe("תחליפי חלב");
    expect(suggest("חלב 1%")).toBe("חלב ושמנת");
  });
  it("routes products by what they are", () => {
    expect(suggest("קופסא BIO 1")).toBe("קופסאות ואריזות");
    expect(suggest("רוטב שזיפים חמוץ מתוק")).toBe("רטבים");
    expect(suggest("טחינה גולמית")).toBe("ממרחים וטחינה");
    expect(suggest("חזה עוף קפוא")).toBe("עוף והודו");
  });
  it("sends frozen produce and dough to the frozen department", () => {
    expect(suggest("מנגו קפוא")).toBe("פירות קפואים");
    expect(suggest("אננס קפוא קוביות")).toBe("פירות קפואים");
    expect(suggest("כרובית קפואה")).toBe("ירקות קפואים");
    expect(suggest("אפונה קפואה")).toBe("ירקות קפואים");
    expect(suggest("שעועית ירוקה קפואה")).toBe("ירקות קפואים");
    expect(suggest("ציפס 9 ממ")).toBe("צ׳יפס ותפוחי אדמה");
    expect(suggest("בצק עלים קפוא")).toBe("בצקים ומאפים קפואים");
    expect(suggest("שמנת מתוקה")).toBe("חלב ושמנת");
  });
  it("returns null when nothing fits or the category is not allowed", () => {
    expect(suggest("משהו אחר לגמרי")).toBeNull();
    expect(
      suggestCategory("שמן זית", catalog, [{ id: "x", name: "גבינות" }]),
    ).toBeNull();
  });
  it("every keyword list belongs to a real subcategory", () => {
    const names = new Set(categories.map((c) => c.name));
    for (const k of Object.keys(CATEGORY_KEYWORDS))
      expect(names.has(k), k).toBe(true);
  });
});

describe("storage and tags", () => {
  it("suggests frozen from the name", () => {
    expect(suggestStorage("חזה עוף קפוא")).toBe("FROZEN");
    expect(suggestStorage("חזה עוף טרי")).toBeNull();
  });
  it("keeps only known tags", () => {
    expect(cleanTags(["טבעוני", "משהו", "אורגני"])).toEqual([
      "טבעוני",
      "אורגני",
    ]);
  });
});

describe("frozenCategoryChoice", () => {
  const places = [
    { id: "fruit", name: "פירות", department: "פירות וירקות" },
    { id: "veg", name: "ירקות פרי", department: "פירות וירקות" },
    { id: "chicken", name: "עוף והודו", department: "בשר ועוף" },
    { id: "ffruit", name: "פירות קפואים", department: "קפואים" },
    { id: "fveg", name: "ירקות קפואים", department: "קפואים" },
    { id: "fries", name: "צ׳יפס ותפוחי אדמה", department: "קפואים" },
  ];
  const m = (name: string, categoryId: string, suppliers: number[], storage: "FROZEN" | null = null) => ({
    name,
    categoryId,
    storage,
    suppliers,
  });

  it("frozen mango: two places, frozen department recommended by structure", () => {
    const c = frozenCategoryChoice("מנגו קפוא", [m("מנגו", "fruit", [1, 2, 3])], places)!;
    expect(c.options.map((o) => o.id)).toEqual(["ffruit", "fruit"]);
    expect(c.options[0].recommended).toBe(true);
    expect(c.byData).toBe(false);
    // מנגו טרי לא נספר: רק מוצרים קפואים דומים
    expect(c.options[1].suppliers).toBe(0);
  });

  it("frozen chicken breast: one place (chicken) with frozen storage", () => {
    const c = frozenCategoryChoice(
      "חזה עוף קפוא",
      [m("חזה עוף", "chicken", [1]), m("חזה עוף קפוא", "chicken", [2, 3], "FROZEN")],
      places,
    )!;
    expect(c.options).toHaveLength(1);
    expect(c.options[0]).toMatchObject({ id: "chicken", recommended: true, suppliers: 2 });
  });

  it("supplier data overrides the structure when most suppliers disagree clearly", () => {
    const c = frozenCategoryChoice(
      "אננס קפוא",
      [m("אננס קפוא חתוך", "fruit", [1, 2, 3], "FROZEN"), m("אננס קפוא", "ffruit", [4])],
      places,
    )!;
    expect(c.byData).toBe(true);
    expect(c.options[0]).toMatchObject({ id: "fruit", recommended: true, suppliers: 3 });
  });

  it("not frozen or fries: no dilemma", () => {
    expect(frozenCategoryChoice("מנגו", [], places)).toBeNull();
    expect(frozenCategoryChoice("ציפס קפוא", [], places)).toBeNull();
  });
});
