import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { needsRenewal, newSession, revokeUntil, SESSION_ABSOLUTE, signSession, verifySession } from "./session";

beforeAll(() => {
  process.env.SESSION_SECRET = "test-secret-test-secret-test-secret-1234";
});

afterEach(() => vi.useRealTimers());

const DAY = 86_400_000;

describe("session tokens", () => {
  it("round-trips a session", async () => {
    const token = await signSession({ userId: "u1", role: "SUPPLIER", name: "דנה", v: 2 });
    expect(await verifySession(token)).toMatchObject({ userId: "u1", role: "SUPPLIER", name: "דנה", v: 2 });
  });

  it("rejects a tampered or missing token", async () => {
    const token = await signSession({ userId: "u1", role: "CUSTOMER", name: "x", v: 0 });
    expect(await verifySession(token.slice(0, -2) + "xx")).toBeNull();
    expect(await verifySession(undefined)).toBeNull();
  });

  it("keeps the session id and start time when renewed", async () => {
    vi.useFakeTimers({ now: new Date("2026-11-01T08:00:00Z") });
    const first = newSession({ id: "u1", role: "CUSTOMER", name: "דנה", sessionVersion: 0 });
    const token = await signSession(first);
    vi.setSystemTime(new Date("2026-11-03T08:00:00Z"));
    const read = (await verifySession(token))!;
    expect(needsRenewal(read)).toBe(true);
    const renewed = (await verifySession(await signSession(read)))!;
    expect(renewed.sid).toBe(first.sid);
    expect(renewed.start).toBe(first.start);
    expect(needsRenewal(renewed)).toBe(false);
  });

  it("stays logged in through renewals, but asks for the password after half a year", async () => {
    const t0 = new Date("2026-01-01T08:00:00Z").getTime();
    vi.useFakeTimers({ now: t0 });
    let token = await signSession(newSession({ id: "u1", role: "SUPPLIER", name: "x", sessionVersion: 0 }));
    // שימוש כל 20 יום: העוגייה מתחדשת ונשארת תקפה
    for (let day = 20; day < 180; day += 20) {
      vi.setSystemTime(t0 + day * DAY);
      const s = await verifySession(token);
      expect(s).not.toBeNull();
      token = await signSession(s!);
    }
    vi.setSystemTime(t0 + (SESSION_ABSOLUTE / 86_400 + 1) * DAY);
    expect(await verifySession(token)).toBeNull();
  });

  it("logs out after 30 days without use", async () => {
    const t0 = new Date("2026-01-01T08:00:00Z").getTime();
    vi.useFakeTimers({ now: t0 });
    const token = await signSession(newSession({ id: "u1", role: "SUPPLIER", name: "x", sessionVersion: 0 }));
    vi.setSystemTime(t0 + 31 * DAY);
    expect(await verifySession(token)).toBeNull();
  });

  it("keeps a logout until every renewed cookie would have expired", () => {
    const start = Math.floor(new Date("2026-01-01T00:00:00Z").getTime() / 1000);
    expect(revokeUntil({ start }).getTime()).toBe((start + SESSION_ABSOLUTE + 30 * 86_400) * 1000);
  });
});
