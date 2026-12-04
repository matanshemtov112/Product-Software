import { describe, expect, it } from "vitest";
import { emailValidityMessage } from "./email-input";

const bad = { valueMissing: false, typeMismatch: true };

describe("emailValidityMessage", () => {
  it("explains what is wrong, in Hebrew, with an example", () => {
    expect(emailValidityMessage("", { valueMissing: true, typeMismatch: false })).toBe("נא להזין כתובת אימייל.");
    expect(emailValidityMessage("dana.business.co.il", bad)).toContain("חסר הסימן @");
    expect(emailValidityMessage("dana@", bad)).toContain("אחרי הסימן @");
    expect(emailValidityMessage("@business.co.il", bad)).toContain("לפני הסימן @");
    expect(emailValidityMessage("da na@x", bad)).toContain("אינה תקינה");
    expect(emailValidityMessage("dana@x.co.il", { valueMissing: false, typeMismatch: false })).toBe("");
  });
});
