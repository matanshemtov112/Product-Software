import { describe, expect, it } from "vitest";
import {
  billingActive,
  billingAllowsLeads,
  freeDays,
  graceDays,
  freeUntilFrom,
  billingState,
  cardExpired,
  leadPrice,
  parsePriceTable,
  withVat,
} from "./lead-billing";
import { chargeCard, demoTokenize } from "./provider";

describe("price table", () => {
  const table = parsePriceTable("5000:40, 15000:60, *:90");
  it("parses shekel tiers", () => {
    expect(table).toEqual([
      { upToAgorot: 500_000, priceAgorot: 4000 },
      { upToAgorot: 1_500_000, priceAgorot: 6000 },
      { upToAgorot: null, priceAgorot: 9000 },
    ]);
  });
  it("prices a lead by monthly basket value", () => {
    expect(leadPrice(500_000, table)).toBe(4000);
    expect(leadPrice(500_001, table)).toBe(6000);
    expect(leadPrice(9_000_000, table)).toBe(9000);
  });
  it("no table = no price", () => {
    expect(leadPrice(100_000, null)).toBeNull();
    expect(parsePriceTable(undefined)).toBeNull();
  });
  it("rejects broken tables", () => {
    expect(parsePriceTable("5000:40")).toBeNull(); // אין מדרגה פתוחה
    expect(parsePriceTable("15000:60,5000:40,*:90")).toBeNull(); // לא עולה
    expect(parsePriceTable("abc:1,*:2")).toBeNull();
  });
});

describe("billing switch", () => {
  it("is off unless active and a provider is set", () => {
    expect(billingActive({})).toBe(false);
    expect(billingActive({ BILLING_ACTIVE: "1" })).toBe(false);
    expect(
      billingActive({ BILLING_ACTIVE: "1", BILLING_PROVIDER: "demo" }),
    ).toBe(true);
  });
});

describe("billingState", () => {
  const now = new Date("2027-03-10T10:00:00Z");
  const card = { expMonth: 12, expYear: 2028 };
  it("needs annex and a valid card", () => {
    expect(
      billingState({
        annexAccepted: false,
        card,
        oldestUnpaidFailedAt: null,
        now,
      }),
    ).toBe("NOT_READY");
    expect(
      billingState({
        annexAccepted: true,
        card: null,
        oldestUnpaidFailedAt: null,
        now,
      }),
    ).toBe("NOT_READY");
    expect(
      billingState({
        annexAccepted: true,
        card: { expMonth: 2, expYear: 2027 },
        oldestUnpaidFailedAt: null,
        now,
      }),
    ).toBe("NOT_READY");
    expect(
      billingState({
        annexAccepted: true,
        card,
        oldestUnpaidFailedAt: null,
        now,
      }),
    ).toBe("OK");
  });
  it("blocks only after the grace period", () => {
    const failed = (days: number) =>
      new Date(now.getTime() - days * 86_400_000);
    expect(
      billingState({
        annexAccepted: true,
        card,
        oldestUnpaidFailedAt: failed(3),
        now,
        graceDays: 7,
      }),
    ).toBe("OK");
    expect(
      billingState({
        annexAccepted: true,
        card,
        oldestUnpaidFailedAt: failed(8),
        now,
        graceDays: 7,
      }),
    ).toBe("OVERDUE");
  });
});

describe("helpers", () => {
  it("adds 18% VAT", () => {
    expect(withVat(10_000)).toEqual({
      amountAgorot: 10_000,
      vatAgorot: 1800,
      totalAgorot: 11_800,
    });
  });
  it("card expires at the end of its month", () => {
    expect(
      cardExpired(
        { expMonth: 3, expYear: 2027 },
        new Date("2027-03-31T12:00:00Z"),
      ),
    ).toBe(false);
    expect(
      cardExpired(
        { expMonth: 3, expYear: 2027 },
        new Date("2027-04-01T00:00:00Z"),
      ),
    ).toBe(true);
  });
  it("demo provider: luhn, declines, charges", async () => {
    expect(demoTokenize("1234").ok).toBe(false);
    expect(demoTokenize("4111111111150002")).toMatchObject({
      ok: false,
      reason: "הכרטיס נדחה על ידי חברת האשראי",
    });
    const ok = demoTokenize("4111 1111 1111 1111");
    expect(ok).toMatchObject({ ok: true, last4: "1111", brand: "Visa" });
    expect(
      (await chargeCard({ provider: "demo", token: "t", last4: "1111" }, 100))
        .ok,
    ).toBe(true);
    expect(
      (await chargeCard({ provider: "demo", token: "t", last4: "0069" }, 100))
        .ok,
    ).toBe(false);
  });
});

describe("free first month", () => {
  const now = new Date("2027-02-01T10:00:00Z");
  it("30 days by default, BILLING_FREE_DAYS overrides", () => {
    expect(freeDays({})).toBe(30);
    expect(freeDays({ BILLING_FREE_DAYS: "0" })).toBe(0);
    // שורה ריקה בקובץ ההגדרות לא מבטלת את החודש החינם
    expect(freeDays({ BILLING_FREE_DAYS: "" })).toBe(30);
    expect(graceDays({ BILLING_GRACE_DAYS: " " })).toBe(7);
    expect(freeUntilFrom(now, 30).toISOString()).toBe(
      "2027-03-03T10:00:00.000Z",
    );
  });
  it("new supplier gets leads without card during the free period, never with debt", () => {
    const soon = new Date(now.getTime() + 86_400_000);
    const past = new Date(now.getTime() - 86_400_000);
    expect(
      billingAllowsLeads({ billingStatus: "NOT_READY", freeUntil: soon }, now),
    ).toBe(true);
    expect(
      billingAllowsLeads({ billingStatus: "NOT_READY", freeUntil: past }, now),
    ).toBe(false);
    expect(
      billingAllowsLeads({ billingStatus: "NOT_READY", freeUntil: null }, now),
    ).toBe(false);
    expect(
      billingAllowsLeads({ billingStatus: "OVERDUE", freeUntil: soon }, now),
    ).toBe(false);
    expect(
      billingAllowsLeads({ billingStatus: "OK", freeUntil: null }, now),
    ).toBe(true);
  });
});
