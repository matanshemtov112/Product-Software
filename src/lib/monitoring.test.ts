import { describe, expect, it } from "vitest";
import { routeKey } from "./monitoring";

describe("routeKey", () => {
  it("drops query strings and ids so errors group by page", () => {
    expect(routeKey("/customer/inquiries/cmh1x2y3z4a5b6c7d8e9f0g1?x=a@b.com")).toBe("/customer/inquiries/:id");
    expect(routeKey("/supplier/products/123/edit")).toBe("/supplier/products/:id/edit");
    expect(routeKey("/customer")).toBe("/customer");
    expect(routeKey("")).toBe("/");
  });
});
