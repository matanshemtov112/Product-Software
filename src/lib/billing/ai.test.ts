import { describe, expect, it } from "vitest";
import { addUsage, type AgentTurnUsage } from "@/lib/agent/core";
import { accessAllows, accessNote, decideAccess, estimateCostUsd, freeMessagesPerMonth, lockedText } from "./ai";
import { FEATURES } from "./plans";

describe("עוזר AI: חינם בפיילוט, מוכן לתשלום", () => {
  it("כשהתשלום כבוי, העוזר פתוח לכולם בלי קשר לשימוש", () => {
    const s = decideAccess({ paid: false, subscribed: false, usedThisMonth: 999, freePerMonth: 0 });
    expect(s).toEqual({ kind: "free" });
    expect(accessAllows(s)).toBe(true);
    expect(accessNote(s)).toBe("כאן כדי לחסוך לך זמן וכסף.");
    // בתקופת ההשקה לא רומזים שהעוזר יעלה כסף בהמשך
    expect(accessNote(s)).not.toMatch(/חינם|תשלום|מנוי/);
  });

  it("בתשלום עם מנוי: פתוח בלי הגבלה", () => {
    const s = decideAccess({ paid: true, subscribed: true, usedThisMonth: 999, freePerMonth: 20 });
    expect(s).toEqual({ kind: "subscribed" });
    expect(accessAllows(s)).toBe(true);
  });

  it("בתשלום בלי מנוי: הודעות חינם עד המכסה, ואז נעול", () => {
    expect(decideAccess({ paid: true, subscribed: false, usedThisMonth: 5, freePerMonth: 20 })).toEqual({
      kind: "trial",
      left: 15,
      total: 20,
    });
    const locked = decideAccess({ paid: true, subscribed: false, usedThisMonth: 20, freePerMonth: 20 });
    expect(locked).toEqual({ kind: "locked", total: 20 });
    expect(accessAllows(locked)).toBe(false);
    expect(lockedText("supplier", 20)).toContain("(20)");
    // ברירת המחדל: בלי מנוי אין אף הודעה חינם
    expect(decideAccess({ paid: true, subscribed: false, usedThisMonth: 0, freePerMonth: 0 })).toEqual({ kind: "locked", total: 0 });
    expect(lockedText("customer", 0)).not.toContain("נוצלו");
  });

  it("בלי הודעות חינם (0): נעול מיד", () => {
    const s = decideAccess({ paid: true, subscribed: false, usedThisMonth: 0, freePerMonth: 0 });
    expect(s.kind).toBe("locked");
    expect(lockedText("customer", 0)).not.toContain("נוצלו");
  });

  it("מספר ההודעות החינמיות מהסביבה, עם ברירת מחדל לערך לא תקין", () => {
    expect(freeMessagesPerMonth({})).toBe(0);
    expect(freeMessagesPerMonth({ AI_FREE_MESSAGES: "0" })).toBe(0);
    expect(freeMessagesPerMonth({ AI_FREE_MESSAGES: "50" })).toBe(50);
    expect(freeMessagesPerMonth({ AI_FREE_MESSAGES: "-3" })).toBe(0);
    expect(freeMessagesPerMonth({ AI_FREE_MESSAGES: "abc" })).toBe(0);
  });

  it("הערכת עלות רק כשהמחירים מוגדרים", () => {
    const usage = { inputTokens: 1_000_000, outputTokens: 100_000, cacheReadTokens: 1_000_000, cacheWriteTokens: 0 };
    expect(estimateCostUsd(usage, {})).toBeNull();
    // 1M קלט × 4 + 0.1M פלט × 20 + 1M מהמטמון × 0.4
    expect(estimateCostUsd(usage, { AI_PRICE_INPUT_PER_MTOK: "4", AI_PRICE_OUTPUT_PER_MTOK: "20" })).toBeCloseTo(6.4);
  });

  it("סכום הטוקנים של כל הקריאות בתור", () => {
    const total: AgentTurnUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
    addUsage(total, { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 100, cache_creation_input_tokens: 7 } as never);
    addUsage(total, { input_tokens: 3, output_tokens: 2, cache_read_input_tokens: null, cache_creation_input_tokens: null } as never);
    addUsage(total, undefined);
    expect(total).toEqual({ inputTokens: 13, outputTokens: 7, cacheReadTokens: 100, cacheWriteTokens: 7 });
  });

  it("לכל צד יש אפשרות במנויים", () => {
    expect(FEATURES.supplierAssistant.plans).toContain("Pro");
    expect(FEATURES.customerAssistant.plans).toContain("Premium");
  });
});
