import { describe, expect, it } from "vitest";
import { LEGAL_DOCS, missingDocs, requiredDocs } from "./documents";

describe("requiredDocs", () => {
  it("asks a business manager for the business terms, privacy, contact sharing and authority", () => {
    expect(requiredDocs("CUSTOMER", true)).toEqual(["TERMS", "PRIVACY", "CONTACT_SHARING", "AUTHORITY"]);
  });
  it("asks a supplier for the supplier agreement", () => {
    expect(requiredDocs("SUPPLIER", true)).toEqual(["SUPPLIER_TERMS", "PRIVACY", "AUTHORITY"]);
  });
  it("does not ask a team member who is not a manager to bind the business", () => {
    expect(requiredDocs("CUSTOMER", false)).toEqual(["TERMS", "PRIVACY", "CONTACT_SHARING"]);
  });
  it("asks nothing of a platform admin", () => {
    expect(requiredDocs("ADMIN", true)).toEqual([]);
  });
});

describe("missingDocs", () => {
  const current = (doc: keyof typeof LEGAL_DOCS) => ({ document: doc, version: LEGAL_DOCS[doc].version });

  it("is empty when every document was accepted in its current version", () => {
    expect(missingDocs([current("TERMS"), current("PRIVACY")], ["TERMS", "PRIVACY"])).toEqual([]);
  });
  it("asks again for a document accepted only in an older version", () => {
    expect(missingDocs([{ document: "TERMS", version: "old" }, current("PRIVACY")], ["TERMS", "PRIVACY"])).toEqual([
      "TERMS",
    ]);
  });
  it("lists documents never accepted", () => {
    expect(missingDocs([], ["SUPPLIER_TERMS", "PRIVACY"])).toEqual(["SUPPLIER_TERMS", "PRIVACY"]);
  });
});
