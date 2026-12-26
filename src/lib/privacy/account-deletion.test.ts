import { describe, expect, it } from "vitest";
import { deletedEmail, deletionDate, DELETION_GRACE_DAYS, isDeletedEmail } from "./account-deletion";
import { RETENTION } from "./retention";

describe("account deletion", () => {
  it("replaces the email with a unique address that cannot receive mail", () => {
    expect(deletedEmail("u1")).toBe("deleted-u1@deleted.invalid");
    expect(isDeletedEmail(deletedEmail("u1"))).toBe(true);
    expect(isDeletedEmail("owner@cafe.co.il")).toBe(false);
  });
  it("deletes for good 30 days after the request", () => {
    const requested = new Date("2026-12-01T10:00:00Z");
    expect(deletionDate(requested).toISOString()).toBe("2026-12-31T10:00:00.000Z");
  });
  it("shows the same grace period on the privacy page", () => {
    expect(RETENTION.deletionGraceDays).toBe(DELETION_GRACE_DAYS);
  });
});
