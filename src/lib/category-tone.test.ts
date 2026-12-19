import { describe, expect, it } from "vitest";
import { categoryTone } from "./category-tone";

describe("categoryTone", () => {
  it("maps departments, and subcategories through their parent", () => {
    expect(categoryTone({ name: "בשר ועוף" })).toBe("meat");
    expect(categoryTone({ name: "שמנים", parent: { name: "שמנים, רטבים ותבלינים" } })).toBe("oil");
    expect(categoryTone({ name: "חומרי ניקוי", parent: { name: "ניקיון והיגיינה" } })).toBe("cleaning");
    expect(categoryTone({ name: "ירקות עלים חדשים", parent: { name: "פירות וירקות" } })).toBe("produce");
  });
  it("frozen products get the frozen tone from any department", () => {
    expect(categoryTone({ name: "ירקות חתוכים ומוכנים", parent: { name: "פירות וירקות" } }, "FROZEN")).toBe("frozen");
  });
  it("falls back to other", () => {
    expect(categoryTone({ name: "משקאות" })).toBe("other");
    expect(categoryTone(null)).toBe("other");
  });
});
