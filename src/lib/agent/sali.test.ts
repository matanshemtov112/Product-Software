import { describe, expect, it } from "vitest";
import { saliAllowed } from "./sali";

describe("saliAllowed", () => {
  it("shows Sali while the assistant is free or with a subscription", () => {
    expect(saliAllowed({ kind: "free" })).toBe(true);
    expect(saliAllowed({ kind: "subscribed" })).toBe(true);
  });
  it("hides Sali without a subscription, even with trial messages left", () => {
    expect(saliAllowed({ kind: "trial", left: 5, total: 20 })).toBe(false);
    expect(saliAllowed({ kind: "locked", total: 20 })).toBe(false);
  });
});
