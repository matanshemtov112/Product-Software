"use server";

import { requireRole } from "@/lib/auth/current";
import { cancelNote, confirmAction, parseHistory, runAgent } from "@/lib/agent/core";
import { CUSTOMER_SYSTEM } from "@/lib/agent/customer/prompt";
import { CUSTOMER_TOOLS, type CustomerOrg } from "@/lib/agent/customer/tools";
import type { AgentContext, AgentMessage, ConfirmResult, TurnResult } from "@/lib/agent/types";
import { customerForUser } from "@/lib/customer/quotes";
import { customerFakeCall, customerFakeEnabled } from "@/lib/agent/customer/dev-fake";
import { accessAllows, assistantAccess, lockedText, recordAgentUsage } from "@/lib/billing/ai";

/** המשתמש המחובר והמסעדה שלו; נבדק מחדש בכל הודעה */
async function context(): Promise<AgentContext<CustomerOrg>> {
  const session = await requireRole("CUSTOMER");
  const customer = await customerForUser(session.userId);
  return { userId: session.userId, org: { customerId: customer.id, businessName: customer.businessName } };
}

export async function customerAgentTurn(rawHistory: unknown, text: string): Promise<TurnResult> {
  const ctx = await context();
  const history = parseHistory(rawHistory, { side: "customer", userId: ctx.userId });
  if (!history) {
    return { history: [], display: [{ type: "error", text: "השיחה לא תקינה. התחלנו שיחה חדשה, נסו לשאול שוב." }] };
  }
  // בפיילוט חינם; כשהעוזר בתשלום, בלי מנוי יש מספר הודעות חינם בחודש
  const access = await assistantAccess({ side: "customer", orgId: ctx.org.customerId });
  if (!accessAllows(access)) {
    return { history, display: [{ type: "error", text: lockedText("customer", access.kind === "locked" ? access.total : 0) }] };
  }
  const fake = customerFakeEnabled();
  return runAgent({
    side: "customer",
    system: CUSTOMER_SYSTEM,
    tools: CUSTOMER_TOOLS,
    ctx,
    history,
    userText: String(text ?? ""),
    limitKey: ctx.userId,
    orgLimitKey: `customer:${ctx.org.customerId}`,
    call: fake ? customerFakeCall : undefined,
    onUsage: (usage) =>
      recordAgentUsage({ userId: ctx.userId, side: "customer", customerId: ctx.org.customerId }, usage),
  });
}

export async function customerAgentConfirm(token: string): Promise<ConfirmResult> {
  const ctx = await context();
  return confirmAction({ side: "customer", token: String(token ?? ""), tools: CUSTOMER_TOOLS, ctx });
}

export async function customerAgentCancel(title: string): Promise<AgentMessage> {
  const session = await requireRole("CUSTOMER");
  return cancelNote({ side: "customer", userId: session.userId }, String(title ?? "").slice(0, 200));
}
