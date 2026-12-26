import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  googleAuthorizeUrl,
  identityFrom,
  type LinkCandidate,
  matchUser,
  pkceChallenge,
  pkcePair,
  supabaseAuthConfig,
} from "./supabase";

const env = (e: Record<string, string>) => e as unknown as NodeJS.ProcessEnv;
const user = (over: Partial<LinkCandidate> = {}): LinkCandidate => ({
  id: "u1",
  authUserId: null,
  email: "dana@x.com",
  phone: "052-1234567",
  phoneVerifiedAt: new Date("2026-01-01T00:00:00Z"),
  ...over,
});

describe("supabaseAuthConfig", () => {
  it("is off without url, key or any method", () => {
    expect(supabaseAuthConfig(env({}))).toBeNull();
    expect(supabaseAuthConfig(env({ SUPABASE_URL: "https://abc.supabase.co", SUPABASE_PUBLISHABLE_KEY: "k" }))).toBeNull();
  });
  it("rejects a url that is not a supabase project", () => {
    expect(
      supabaseAuthConfig(env({ SUPABASE_URL: "https://evil.com", SUPABASE_PUBLISHABLE_KEY: "k", SUPABASE_AUTH_GOOGLE: "1" })),
    ).toBeNull();
  });
  it("reads the enabled methods", () => {
    expect(
      supabaseAuthConfig(
        env({ SUPABASE_URL: "https://abc.supabase.co/", SUPABASE_PUBLISHABLE_KEY: "k", SUPABASE_AUTH_PHONE: "1" }),
      ),
    ).toEqual({ url: "https://abc.supabase.co", key: "k", google: false, phone: true });
  });
});

describe("pkce", () => {
  it("challenge is base64url sha256 of the verifier", () => {
    const { verifier, challenge } = pkcePair();
    expect(verifier.length).toBeGreaterThanOrEqual(43);
    const expected = createHash("sha256").update(verifier).digest("base64url");
    expect(challenge).toBe(expected);
    expect(pkceChallenge(verifier)).toBe(expected);
  });
  it("builds the authorize url", () => {
    const url = new URL(
      googleAuthorizeUrl({ url: "https://abc.supabase.co", key: "k", google: true, phone: false }, "http://localhost:3000/auth/callback", "ch"),
    );
    expect(url.pathname).toBe("/auth/v1/authorize");
    expect(url.searchParams.get("provider")).toBe("google");
    expect(url.searchParams.get("code_challenge_method")).toBe("s256");
    expect(url.searchParams.get("redirect_to")).toBe("http://localhost:3000/auth/callback");
  });
});

describe("identityFrom", () => {
  it("keeps only confirmed email and phone", () => {
    expect(
      identityFrom({ access_token: "t", user: { id: "a", email: "Dana@X.com", email_confirmed_at: "2026-01-01", phone: "972521234567" } }),
    ).toEqual({ authUserId: "a", email: "dana@x.com", phone: null, accessToken: "t" });
    expect(identityFrom({ access_token: "t", user: { id: "a", phone: "972521234567", phone_confirmed_at: "x" } })?.phone).toBe(
      "+972521234567",
    );
    expect(identityFrom({ user: { id: "a" } })).toBeNull();
  });
});

describe("matchUser", () => {
  const google = { authUserId: "g1", email: "dana@x.com", phone: null };
  const sms = { authUserId: "s1", email: null, phone: "+972521234567" };

  it("prefers an existing link", () => {
    const linked = user({ id: "u9", authUserId: "g1" });
    expect(matchUser(google, linked, user(), [])).toEqual({ user: linked, link: false });
  });
  it("links by verified email", () => {
    expect(matchUser(google, null, user(), [])).toEqual({ user: user(), link: true });
  });
  it("does not take an account linked to another identity", () => {
    expect(matchUser(google, null, user({ authUserId: "other" }), [])).toEqual({ error: "taken" });
  });
  it("links by a phone verified in the app only", () => {
    expect(matchUser(sms, null, null, [user({ phoneVerifiedAt: null })])).toEqual({ error: "none" });
    expect(matchUser(sms, null, null, [user()])).toEqual({ user: user(), link: true });
  });
  it("refuses a phone verified on two accounts", () => {
    expect(matchUser(sms, null, null, [user(), user({ id: "u2" })])).toEqual({ error: "ambiguous" });
  });
  it("never creates an account", () => {
    expect(matchUser(google, null, null, [])).toEqual({ error: "none" });
  });
});
