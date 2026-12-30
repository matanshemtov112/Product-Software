import { describe, expect, it } from "vitest";
import {
  invoiceRequestNotification,
  invoiceRequestText,
  weekReminder,
  billability,
  canDispute,
  contactQuestionDue,
  gateDecision,
  GATE_CLOSED_MESSAGE,
  israelMonth,
  israelMonthRange,
  notBillableLabel,
  previousMonth,
} from "./leads";

const DAY = 86_400_000;
const now = new Date("2026-12-22T10:00:00Z");

describe("billability", () => {
  it("בחודש הראשון של הספק פנייה לא נספרת, ואחריו כן", () => {
    const freeUntil = new Date(now.getTime() + 3_600_000);
    expect(billability({ createdAt: now, previousLeadAt: null, existingCustomer: false, freeUntil })).toEqual({
      billable: false,
      reason: "FREE_PERIOD",
    });
    const ended = new Date(now.getTime() - 1);
    expect(billability({ createdAt: now, previousLeadAt: null, existingCustomer: false, freeUntil: ended }).billable).toBe(
      true,
    );
  });

  it("פנייה ראשונה של עסק חדש נספרת", () => {
    expect(billability({ createdAt: now, previousLeadAt: null, existingCustomer: false })).toEqual({
      billable: true,
      reason: null,
    });
  });

  it("פנייה חוזרת בתוך 60 יום היא כפילות", () => {
    const r = billability({ createdAt: now, previousLeadAt: new Date(now.getTime() - 59 * DAY), existingCustomer: false });
    expect(r).toEqual({ billable: false, reason: "DUPLICATE" });
  });

  it("אחרי 60 יום נספרת שוב", () => {
    const r = billability({ createdAt: now, previousLeadAt: new Date(now.getTime() - 61 * DAY), existingCustomer: false });
    expect(r.billable).toBe(true);
  });

  it("לקוח קיים גובר על כפילות", () => {
    const r = billability({ createdAt: now, previousLeadAt: new Date(now.getTime() - DAY), existingCustomer: true });
    expect(r).toEqual({ billable: false, reason: "EXISTING_CUSTOMER" });
  });

  it("תווית בעברית לכל סיבה", () => {
    expect(notBillableLabel("DISPUTE_APPROVED")).toContain("ערעור");
    expect(notBillableLabel(null)).toBe("");
  });
});

describe("gateDecision", () => {
  it("בלי הגבלות: פתוח", () => {
    expect(gateDecision({ monthlyCap: null, usedThisMonth: 99, minValueAgorot: null, valueAgorot: 1 })).toEqual({
      ok: true,
    });
  });

  it("תקרה מלאה: סגור", () => {
    expect(gateDecision({ monthlyCap: 5, usedThisMonth: 5, minValueAgorot: null, valueAgorot: 100_000 })).toEqual({
      ok: false,
      reason: GATE_CLOSED_MESSAGE,
    });
    expect(gateDecision({ monthlyCap: 5, usedThisMonth: 4, minValueAgorot: null, valueAgorot: 100_000 }).ok).toBe(true);
  });

  it("סל קטן מהמינימום: סגור", () => {
    expect(gateDecision({ monthlyCap: null, usedThisMonth: 0, minValueAgorot: 200_000, valueAgorot: 199_999 }).ok).toBe(
      false,
    );
    expect(gateDecision({ monthlyCap: null, usedThisMonth: 0, minValueAgorot: 200_000, valueAgorot: 200_000 }).ok).toBe(
      true,
    );
  });

  it("תקרה 0 סוגרת הכול", () => {
    expect(gateDecision({ monthlyCap: 0, usedThisMonth: 0, minValueAgorot: null, valueAgorot: 1 }).ok).toBe(false);
  });
});

describe("canDispute", () => {
  const lead = { createdAt: new Date(now.getTime() - 6 * DAY), disputeStatus: null, billable: true };
  it("בתוך 7 ימים אפשר", () => expect(canDispute(lead, now)).toBe(true));
  it("אחרי 7 ימים אי אפשר", () =>
    expect(canDispute({ ...lead, createdAt: new Date(now.getTime() - 8 * DAY) }, now)).toBe(false));
  it("ערעור קיים או פנייה שלא לחיוב: אי אפשר", () => {
    expect(canDispute({ ...lead, disputeStatus: "OPEN" }, now)).toBe(false);
    expect(canDispute({ ...lead, billable: false }, now)).toBe(false);
  });
});

describe("contactQuestionDue", () => {
  it("רק אחרי 48 שעות ורק אם לא ענה", () => {
    expect(contactQuestionDue({ createdAt: new Date(now.getTime() - 47 * 3_600_000), customerConfirmed: null }, now)).toBe(
      false,
    );
    expect(contactQuestionDue({ createdAt: new Date(now.getTime() - 48 * 3_600_000), customerConfirmed: null }, now)).toBe(
      true,
    );
    expect(contactQuestionDue({ createdAt: new Date(now.getTime() - 3 * DAY), customerConfirmed: false }, now)).toBe(
      false,
    );
  });
});

describe("חודשים בשעון ישראל", () => {
  it("חצות בישראל בתחילת החודש", () => {
    // 1 בדצמבר 00:00 בישראל = 30 בנובמבר 22:00 UTC (חורף)
    expect(israelMonthRange("2026-12").start.toISOString()).toBe("2026-11-30T22:00:00.000Z");
    expect(israelMonthRange("2026-12").end.toISOString()).toBe("2026-12-31T22:00:00.000Z");
    // 1 ביולי בשעון קיץ = 30 ביוני 21:00 UTC
    expect(israelMonthRange("2026-07").start.toISOString()).toBe("2026-06-30T21:00:00.000Z");
  });

  it("רגע אחרי חצות בישראל כבר בחודש החדש", () => {
    expect(israelMonth(new Date("2026-11-30T22:30:00Z"))).toBe("2026-12");
    expect(israelMonth(new Date("2026-11-30T21:30:00Z"))).toBe("2026-11");
  });

  it("החודש הקודם", () => {
    expect(previousMonth("2027-01")).toBe("2026-12");
    expect(previousMonth("2026-12")).toBe("2026-11");
  });
});

describe("weekReminder", () => {
  const now = new Date("2026-12-26T10:00:00Z");
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000);
  it("waits a week", () => {
    expect(weekReminder({ createdAt: ago(6), customerConfirmed: null }, now)).toBeNull();
  });
  it("asks again when unanswered", () => {
    expect(weekReminder({ createdAt: ago(7), customerConfirmed: null }, now)).toBe("ASK_AGAIN");
  });
  it("asks for the invoice when the supplier made contact", () => {
    expect(weekReminder({ createdAt: ago(8), customerConfirmed: true }, now)).toBe("UPLOAD_INVOICE");
  });
  it("stays quiet on no, and stops asking again after 14 days", () => {
    expect(weekReminder({ createdAt: ago(8), customerConfirmed: false }, now)).toBeNull();
    expect(weekReminder({ createdAt: ago(14), customerConfirmed: null }, now)).toBeNull();
  });
  it("still asks for the invoice when the restaurant says yes after 14 days", () => {
    expect(weekReminder({ createdAt: ago(30), customerConfirmed: true }, now)).toBe("UPLOAD_INVOICE");
  });
  it("stops asking for the invoice once it was uploaded or declined", () => {
    const base = { createdAt: ago(8), customerConfirmed: true };
    expect(weekReminder({ ...base, invoiceUploadedAt: ago(1) }, now)).toBeNull();
    expect(weekReminder({ ...base, invoiceDeclinedAt: ago(1) }, now)).toBeNull();
    expect(weekReminder({ ...base, invoiceUploadedAt: null, invoiceDeclinedAt: null }, now)).toBe("UPLOAD_INVOICE");
  });
  it("an invoice state does not cancel the contact question on an unanswered lead", () => {
    expect(weekReminder({ createdAt: ago(8), customerConfirmed: null, invoiceDeclinedAt: ago(1) }, now)).toBe(
      "ASK_AGAIN",
    );
  });
});

describe("invoiceRequestText", () => {
  it("has no reward during the pilot", () => {
    expect(invoiceRequestText("בשרים", false).title).not.toContain("חינם");
  });
  it("offers a free premium month after the pilot", () => {
    expect(invoiceRequestText("בשרים", true).title).toContain("חודש פרמיום חינם");
  });
});

describe("invoiceRequestNotification", () => {
  it("links to the upload page for this inquiry and is sent once per inquiry", () => {
    const n = invoiceRequestNotification({ customerId: "c1", supplierId: "s1", inquiryId: "q1" }, "בשרים");
    expect(n.href).toBe("/customer/invoices/new?lead=q1");
    expect(n.dedupeKey).toBe("lead-invoice:q1");
    expect(n.customerId).toBe("c1");
    expect(n.aboutSupplierId).toBe("s1");
  });
});
