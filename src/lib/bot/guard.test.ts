import { afterEach, describe, expect, it, vi } from "vitest";
import { botReason, formStamp, stampAgeSeconds } from "./guard";

const formWith = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};

describe("bot guard", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("accepts a signed stamp and measures its age", () => {
    const now = Date.now();
    expect(stampAgeSeconds(formStamp(now - 5000), now)).toBeCloseTo(5);
  });

  it("rejects forged, missing, future and stale stamps", () => {
    const now = Date.now();
    const [ts] = formStamp(now - 5000).split(".");
    expect(stampAgeSeconds(`${ts}.forged`, now)).toBeNull();
    expect(stampAgeSeconds(undefined, now)).toBeNull();
    expect(stampAgeSeconds(formStamp(now + 60_000), now)).toBeNull();
    expect(stampAgeSeconds(formStamp(now - 25 * 3600_000), now)).toBeNull();
  });

  it("flags the honeypot, a missing stamp and a too-fast submit", async () => {
    const old = formStamp(Date.now() - 10_000);
    expect(await botReason(formWith({ formStamp: old }))).toBeNull();
    expect(await botReason(formWith({ formStamp: old, website: "http://spam" }))).toBe("honeypot");
    expect(await botReason(formWith({}))).toBe("stamp");
    expect(await botReason(formWith({ formStamp: formStamp() }))).toBe("too_fast");
  });

  it("requires a Turnstile token only when both keys are set", async () => {
    vi.stubEnv("TURNSTILE_SITE_KEY", "site");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret");
    const old = formStamp(Date.now() - 10_000);
    expect(await botReason(formWith({ formStamp: old }))).toBe("turnstile");
  });
});
