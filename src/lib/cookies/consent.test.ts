import { describe, expect, it } from "vitest";
import { allows, buildConsent, CONSENT_VERSION, parseConsent, serializeConsent } from "./consent";

const now = new Date("2026-12-04T12:00:00Z");

describe("cookie consent", () => {
  it("accept turns on every optional category, reject none", () => {
    const a = buildConsent("accept", {}, now);
    expect([a.preferences, a.analytics, a.marketing]).toEqual([true, true, true]);
    const r = buildConsent("reject", { analytics: true }, now);
    expect([r.preferences, r.analytics, r.marketing]).toEqual([false, false, false]);
  });

  it("custom keeps only what was picked", () => {
    const c = buildConsent("custom", { analytics: true }, now);
    expect(c).toMatchObject({ v: CONSENT_VERSION, preferences: false, analytics: true, marketing: false });
  });

  it("round-trips through the cookie with date and version", () => {
    const c = buildConsent("custom", { marketing: true }, now);
    expect(parseConsent(serializeConsent(c), now)).toEqual(c);
  });

  it("asks again on bad data, another version, or after 180 days", () => {
    expect(parseConsent(undefined, now)).toBeNull();
    expect(parseConsent("not json", now)).toBeNull();
    expect(parseConsent(JSON.stringify({ ...buildConsent("accept", {}, now), v: CONSENT_VERSION + 1 }), now)).toBeNull();
    const old = buildConsent("accept", {}, new Date("2026-05-01T00:00:00Z"));
    expect(parseConsent(serializeConsent(old), now)).toBeNull();
  });

  it("nothing optional is allowed without a choice", () => {
    expect(allows(null, "analytics")).toBe(false);
    expect(allows(buildConsent("accept", {}, now), "analytics")).toBe(true);
    expect(allows(buildConsent("reject", {}, now), "analytics")).toBe(false);
  });
});
