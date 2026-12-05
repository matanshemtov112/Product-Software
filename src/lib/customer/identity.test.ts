import { describe, expect, it } from "vitest";
import { businessDomain, normalPhone } from "./identity";

describe("identity helpers", () => {
  it("normalizes Israeli phones", () => {
    expect(normalPhone("052-111-2233")).toBe("0521112233");
    expect(normalPhone("+972 52 111 2233")).toBe("0521112233");
    expect(normalPhone("04-8123456")).toBe("048123456");
    expect(normalPhone("123")).toBeNull();
    expect(normalPhone(null)).toBeNull();
  });
  it("only treats business domains as a link", () => {
    expect(businessDomain("dana@galil-meat.co.il")).toBe("galil-meat.co.il");
    expect(businessDomain("Dana@Gmail.com")).toBeNull();
    expect(businessDomain("x@walla.co.il")).toBeNull();
    expect(businessDomain(undefined)).toBeNull();
  });
});
