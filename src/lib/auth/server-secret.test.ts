import { describe, expect, it } from "vitest";
import { serverSecret } from "./server-secret";

describe("serverSecret", () => {
  it("uses SESSION_SECRET when it is long enough", () => {
    const value = "x".repeat(40);
    expect(serverSecret({ SESSION_SECRET: value, NODE_ENV: "production" })).toBe(value);
  });

  it("refuses to run in production without a real secret", () => {
    expect(() => serverSecret({ NODE_ENV: "production" })).toThrow();
    expect(() => serverSecret({ SESSION_SECRET: "short", NODE_ENV: "production" })).toThrow();
  });

  it("falls back to a fixed value in development and tests", () => {
    expect(serverSecret({ NODE_ENV: "development" })).toBe("dev-secret");
  });
});
