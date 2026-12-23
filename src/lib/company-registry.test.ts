import { describe, expect, it } from "vitest";
import { isActiveStatus, isCorporateNumber, lookupCompany, namesMatch, parseRegistryRow } from "./company-registry";

const reply = (records: unknown[], success = true) =>
  (async () => new Response(JSON.stringify({ success, result: { records } }))) as unknown as typeof fetch;

describe("company registry", () => {
  it("knows which numbers are in the registry", () => {
    expect(isCorporateNumber("516000017")).toBe(true);
    expect(isCorporateNumber("012345674")).toBe(false);
  });
  it("reads a registry row", () => {
    expect(
      parseRegistryRow({ "מספר חברה": 516000017, "שם חברה": "פיצה טובה בע\"מ", "שם באנגלית": "X", "סטטוס חברה": "פעילה", "תת סטטוס": "" }),
    ).toEqual({ number: "516000017", name: 'פיצה טובה בע"מ', status: "פעילה" });
  });
  it("tells active from closed", () => {
    expect(isActiveStatus("פעילה")).toBe(true);
    expect(isActiveStatus("לא פעילה")).toBe(false);
    expect(isActiveStatus("מחוסלת מרצון")).toBe(false);
    expect(isActiveStatus("פעילה זמנית")).toBe(true);
    expect(isActiveStatus("פעילה/בפירוק - בכינוס נכסים")).toBe(false);
  });
  it("finds an active company", async () => {
    const r = await lookupCompany("516000017", reply([{ "מספר חברה": "516000017", "שם חברה": "פיצה טובה בע\"מ", "סטטוס חברה": "פעילה" }]));
    expect(r).toEqual({ kind: "FOUND", name: 'פיצה טובה בע"מ', status: "פעילה", active: true });
  });
  it("reports a missing company, a non-company and a down registry", async () => {
    expect((await lookupCompany("516000017", reply([]))).kind).toBe("NOT_FOUND");
    expect((await lookupCompany("012345674", reply([]))).kind).toBe("NOT_COMPANY");
    const down = (async () => new Response("", { status: 503 })) as unknown as typeof fetch;
    expect((await lookupCompany("516000017", down)).kind).toBe("UNAVAILABLE");
  });
  it("reads the registry's ~ as a quote mark", () => {
    expect(parseRegistryRow({ "מספר חברה": 510000011, "שם חברה": "אולימפיה אוטו בע~מ", "סטטוס חברה": "פעילה", "קוד סטטוס חברה": 0 }))
      .toEqual({ number: "510000011", name: "אולימפיה אוטו בע״מ", status: "פעילה" });
    expect(namesMatch("אולימפיה אוטו בע״מ", "אולימפיה אוטו")).toBe(true);
  });
  it("matches business names loosely", () => {
    expect(namesMatch('פיצה טובה בע"מ', "פיצה טובה")).toBe(true);
    expect(namesMatch("פיצה טובה בע״מ", "מסעדת הים")).toBe(false);
  });
});

import { customerVerificationState } from "./customer/business-verification";
describe("customer verification state", () => {
  it("is verified, pending, rejected or not verified", () => {
    expect(customerVerificationState({ verifiedAt: new Date(), document: { status: "PENDING" } })).toBe("VERIFIED");
    expect(customerVerificationState({ verifiedAt: null, document: { status: "PENDING" } })).toBe("PENDING");
    expect(customerVerificationState({ verifiedAt: null, document: { status: "REJECTED" } })).toBe("REJECTED");
    expect(customerVerificationState({ verifiedAt: null, document: null })).toBe("UNVERIFIED");
  });
});
