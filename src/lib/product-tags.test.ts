import { describe, expect, it } from "vitest";
import { CATEGORY_TREE } from "./category-tree";
import {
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
