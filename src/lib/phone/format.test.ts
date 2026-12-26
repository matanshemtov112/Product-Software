import { describe, expect, it } from "vitest";
import { displayMobile, israeliMobile, maskedMobile } from "./format";
import { smsProvider } from "./sms";

describe("israeli mobile numbers", () => {
  it("accepts the usual ways of writing a mobile number", () => {
    for (const v of ["052-1234567", "0521234567", "+972 52 123 4567", "972521234567", "00972-52-1234567"]) {
      expect(israeliMobile(v)).toBe("+972521234567");
    }
  });
  it("rejects landlines and junk", () => {
    expect(israeliMobile("04-8123456")).toBeNull();
    expect(israeliMobile("052-123")).toBeNull();
    expect(israeliMobile("")).toBeNull();
    expect(israeliMobile(null)).toBeNull();
  });
  it("formats for display", () => {
    expect(displayMobile("+972521234567")).toBe("052-1234567");
    expect(maskedMobile("+972521234567")).toBe("052-***4567");
  });
});

describe("sms provider", () => {
  it("is demo in development, off in production until configured", () => {
    expect(smsProvider({ NODE_ENV: "development" })).toBeNull();
    expect(smsProvider({ NODE_ENV: "development", SMS_PROVIDER: "demo" })).toBe("demo");
    expect(smsProvider({ NODE_ENV: "production" })).toBeNull();
    expect(smsProvider({ NODE_ENV: "production", SMS_PROVIDER: "twilio" })).toBe("twilio");
    expect(smsProvider({ NODE_ENV: "development", SMS_PROVIDER: "off" })).toBeNull();
  });
});
