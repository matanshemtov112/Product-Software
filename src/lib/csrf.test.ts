import { describe, expect, it } from "vitest";
import { crossSiteWrite } from "./csrf";

const h = (values: Record<string, string>) => new Headers(values);

describe("crossSiteWrite", () => {
  it("lets reads through, even from other sites", () => {
    expect(crossSiteWrite("GET", "/customer", h({ origin: "https://evil.example", "sec-fetch-site": "cross-site" }))).toBe(false);
  });

  it("allows a form posted from the site itself", () => {
    expect(crossSiteWrite("POST", "/login", h({ host: "localhost:3000", origin: "http://localhost:3000" }))).toBe(false);
    expect(
      crossSiteWrite("POST", "/admin", h({ host: "internal:3000", "x-forwarded-host": "app.example.co.il", origin: "https://app.example.co.il" })),
    ).toBe(false);
  });

  it("blocks a write sent from another site", () => {
    expect(crossSiteWrite("POST", "/admin/suppliers", h({ host: "app.example.co.il", origin: "https://evil.example" }))).toBe(true);
    expect(crossSiteWrite("POST", "/customer", h({ host: "app.example.co.il", "sec-fetch-site": "cross-site" }))).toBe(true);
    // תת-דומיין הוא אתר אחר מבחינתנו
    expect(crossSiteWrite("POST", "/customer", h({ host: "app.example.co.il", origin: "https://x.example.co.il" }))).toBe(true);
    expect(crossSiteWrite("DELETE", "/api/x", h({ host: "a.co", origin: "null" }))).toBe(true);
    expect(crossSiteWrite("POST", "/api/x", h({ host: "a.co", origin: "not a url" }))).toBe(true);
  });

  it("keeps the one-click unsubscribe from mail programs working", () => {
    expect(crossSiteWrite("POST", "/api/unsubscribe", h({ host: "a.co", origin: "https://mail.example", "sec-fetch-site": "cross-site" }))).toBe(false);
  });
});
