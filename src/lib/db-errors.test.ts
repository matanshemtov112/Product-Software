import { describe, expect, it } from "vitest";
import { isUniqueViolation } from "./db-errors";

describe("isUniqueViolation", () => {
  it("recognizes a duplicate email", () => {
    const e = { code: "P2002", meta: { target: ["email"] } };
    expect(isUniqueViolation(e)).toBe(true);
    expect(isUniqueViolation(e, "email")).toBe(true);
    expect(isUniqueViolation(e, "companyNumber")).toBe(false);
  });
  it("accepts the index name as target", () => {
    expect(isUniqueViolation({ code: "P2002", meta: { target: "User_email_key" } }, "email")).toBe(true);
  });
  it("ignores other errors", () => {
    expect(isUniqueViolation({ code: "P2025" })).toBe(false);
    expect(isUniqueViolation(new Error("x"))).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
  });
});
