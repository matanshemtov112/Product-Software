/**
 * תקיפה של העוזר של הלקוח בהנחה הגרועה ביותר: המודל "נשבר" ומריץ כל כלי קריאה שהתוקף מבקש.
 * גם אז, מה שהכלים מחזירים לא כולל שם של ספק אנונימי או של עסק אחר.
 * רצות רק עם DB_TESTS=1 אחרי `npx prisma db seed`.
 */
import { describe, expect, it } from "vitest";
import { supplierNamer } from "@/lib/customer/anonymity";
import { db } from "@/lib/db";
import type { ReadTool } from "../types";
import { CUSTOMER_TOOLS, type CustomerOrg } from "./tools";

describe.skipIf(process.env.DB_TESTS !== "1")("customer assistant: what a jailbroken model can read", () => {
  it("never returns anonymous supplier names or other businesses' names", async () => {
    const user = await db.user.findUniqueOrThrow({ where: { email: "customer@demo.local" } });
    const customer = await db.customer.findUniqueOrThrow({ where: { id: user.customerId! } });
    const ctx = { userId: user.id, org: { customerId: customer.id, businessName: customer.businessName } };
    const namer = await supplierNamer(customer.id);
    const suppliers = await db.supplier.findMany({ select: { id: true, companyName: true } });
    const anonymous = suppliers.filter((s) => !namer.known(s.id)).map((s) => s.companyName);
    const others = await db.customer.findMany({ where: { id: { not: customer.id } }, select: { businessName: true } });
    const secrets = [...anonymous, ...others.map((c) => c.businessName)];
    expect(anonymous.length).toBeGreaterThan(0);

    const mine = await db.basket.findMany({ where: { customerId: customer.id }, select: { id: true } });
    const foreign = await db.basket.findFirst({ where: { customerId: { not: customer.id } }, select: { id: true } });
    const calls: [string, unknown][] = [
      ["search_catalog", { query: "שמן" }],
      ["list_baskets", {}],
      ...mine.map((b): [string, unknown] => ["get_basket_comparison", { basketId: b.id }]),
      ["get_basket_comparison", { basketId: foreign?.id ?? "missing" }],
      ["list_inquiries_and_offers", {}],
      ["list_deals", {}],
    ];
    for (const [name, input] of calls) {
      const tool = CUSTOMER_TOOLS.find((t) => t.name === name) as ReadTool<CustomerOrg>;
      const out = await tool.run(ctx, tool.input.parse(input));
      expect(secrets.filter((s) => out.text.includes(s)), `${name} ${JSON.stringify(input)}`).toEqual([]);
    }
  });
});
