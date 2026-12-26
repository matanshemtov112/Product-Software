import { describe, expect, it } from "vitest";
import { aliasLabel, assignAliases, namerFrom } from "./anonymity";

describe("aliasLabel", () => {
  it("אותיות עבריות ואחריהן מספרים", () => {
    expect(aliasLabel(0)).toBe("ספק א׳");
    expect(aliasLabel(2)).toBe("ספק ג׳");
    expect(aliasLabel(21)).toBe("ספק ת׳");
    expect(aliasLabel(22)).toBe("ספק 23");
  });
});

describe("assignAliases", () => {
  const ids = ["s1", "s2", "s3", "s4"];

  it("לכל ספק אות אחרת, בלי כפילויות", () => {
    const map = assignAliases("c1", [...ids, "s1"]);
    expect(map.size).toBe(4);
    expect(new Set(map.values()).size).toBe(4);
    expect([...map.values()].sort()).toEqual(["ספק א׳", "ספק ב׳", "ספק ג׳", "ספק ד׳"].sort());
  });

  it("לא תלוי בסדר שבו הספקים הגיעו", () => {
    expect(assignAliases("c1", ids)).toEqual(assignAliases("c1", [...ids].reverse()));
  });

  it("קבוע לאותו עסק", () => {
    expect(assignAliases("c1", ids).get("s3")).toBe(assignAliases("c1", ids).get("s3"));
  });

  it("הסדר שונה בין עסקים (לא לפי סדר ההצטרפות)", () => {
    const many = Array.from({ length: 10 }, (_, i) => `s${i}`);
    const orders = ["c1", "c2", "c3", "c4"].map((c) => many.map((id) => assignAliases(c, many).get(id)).join());
    expect(new Set(orders).size).toBeGreaterThan(1);
  });
});

describe("namerFrom", () => {
  const namer = namerFrom("c1", new Set(["s1"]), ["s1", "s2", "s3"]);

  it("ספק מוכר מוצג בשמו", () => {
    expect(namer.known("s1")).toBe(true);
    expect(namer.name("s1", "ירקות כהן")).toBe("ירקות כהן");
  });

  it("ספק שלא פנו אליו מוצג באות", () => {
    expect(namer.known("s2")).toBe(false);
    expect(namer.name("s2", "פירות לוי")).toMatch(/^ספק [א-ת]׳$/);
    expect(namer.name("s2", "פירות לוי")).toBe(assignAliases("c1", ["s1", "s2", "s3"]).get("s2"));
  });

  it("ספק שלא מגיע לעסק ולא מוכר: 'ספק' בלי שם", () => {
    expect(namer.name("s9", "סוד")).toBe("ספק");
  });
});
