import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  vi.useRealTimers();
});

async function load(env: Record<string, string>) {
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  vi.stubEnv("SESSION_SECRET", "test-secret-test-secret-test-secret-1234");
  vi.resetModules();
  return {
    session: await import("./session"),
    policy: await import("./cookie-policy"),
    mfa: await import("./two-factor"),
  };
}

describe("login cookies", () => {
  it("on the real https site: __Host- name, Secure, HttpOnly, SameSite, whole site, no domain", async () => {
    const { session, mfa } = await load({ NODE_ENV: "production", FORCE_HTTPS: "1" });
    expect(session.SESSION_COOKIE).toBe("__Host-session");
    expect(mfa.MFA_COOKIE).toBe("__Host-mfa_pending");
    const opts = session.sessionCookieOptionsFor("CUSTOMER");
    expect(opts).toMatchObject({ httpOnly: true, secure: true, sameSite: "lax", path: "/" });
    expect(opts).not.toHaveProperty("domain");
  });

  it("uses the https site name also when only APP_URL says https", async () => {
    const { session } = await load({ NODE_ENV: "production", APP_URL: "https://app.example.co.il" });
    expect(session.SESSION_COOKIE).toBe("__Host-session");
  });

  it("keeps the plain name on the local computer (http://localhost)", async () => {
    const { session } = await load({ NODE_ENV: "production", APP_URL: "http://localhost:3000" });
    expect(session.SESSION_COOKIE).toBe("session");
    // Secure עדיין דולק בגרסה המוכנה: דפדפנים מקבלים עוגיות Secure גם ב-http://localhost
    expect(session.sessionCookieOptionsFor("SUPPLIER").secure).toBe(true);
  });

  it("deletes a cookie with the same Secure/path settings, so __Host- cookies really go away", async () => {
    const { policy } = await load({ NODE_ENV: "production", FORCE_HTTPS: "1" });
    const set = vi.fn();
    policy.clearCookie({ set }, "__Host-session");
    expect(set).toHaveBeenCalledWith("__Host-session", "", expect.objectContaining({ secure: true, path: "/", maxAge: 0 }));
  });

  it("gives admins a short session: 2 hours idle and 12 hours at most", async () => {
    const { session } = await load({ NODE_ENV: "test" });
    expect(session.sessionCookieOptionsFor("ADMIN").maxAge).toBe(2 * 3600);
    expect(session.sessionCookieOptionsFor("CUSTOMER").maxAge).toBe(30 * 86_400);

    const t0 = new Date("2026-12-01T08:00:00Z").getTime();
    vi.useFakeTimers({ now: t0 });
    let token = await session.signSession(session.newSession({ id: "a", role: "ADMIN", name: "מנהל", sessionVersion: 0 }));
    // פעיל כל הזמן: העוגייה מתחדשת, אבל אחרי 12 שעות צריך להיכנס שוב
    for (let h = 1; h <= 11; h++) {
      vi.setSystemTime(t0 + h * 3600_000);
      const read = await session.verifySession(token);
      expect(read).not.toBeNull();
      token = await session.signSession(read!);
    }
    vi.setSystemTime(t0 + 12 * 3600_000 + 60_000);
    expect(await session.verifySession(token)).toBeNull();
  });
});
