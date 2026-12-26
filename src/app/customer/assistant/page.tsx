import { Sali } from "@/components/agent/sali";
import { AgentChat } from "@/components/agent/agent-chat";
import { agentEnabled, NOT_CONFIGURED } from "@/lib/agent/core";
import { CUSTOMER_SUGGESTIONS } from "@/lib/agent/customer/prompt";
import { requireRole } from "@/lib/auth/current";
import { customerFakeEnabled } from "@/lib/agent/customer/dev-fake";
import { accessAllows, accessNote, assistantAccess, lockedText } from "@/lib/billing/ai";
import { customerForUser } from "@/lib/customer/quotes";
import { customerAgentCancel, customerAgentConfirm, customerAgentTurn } from "./actions";

export default async function AssistantPage() {
  const session = await requireRole("CUSTOMER");
  const customer = await customerForUser(session.userId);
  const access = await assistantAccess({ side: "customer", orgId: customer.id });
  const enabled = (agentEnabled() || customerFakeEnabled()) && accessAllows(access);
  const note = accessNote(access);
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Sali size={44} />
          העוזר החכם
        </h1>
        <p className="text-sm text-muted">
          כתבו מה אתם צריכים, והעוזר ימצא מוצרים, יבנה ויעדכן סלים, יסביר את ההשוואה ויבדוק את הפניות שלכם. כל שינוי
          מחכה לאישור שלכם, ופניות לספקים אתם שולחים בעצמכם.
        </p>
      </div>
      {!agentEnabled() && !customerFakeEnabled() && (
        <p className="rounded-lg border border-dashed border-border bg-surface p-4 text-sm text-muted">{NOT_CONFIGURED}</p>
      )}
      {access.kind === "locked" && (
        <p className="rounded-lg border border-accent bg-accent-soft p-4 text-sm">{lockedText("customer", access.total)}</p>
      )}
      {note && <p className="text-xs text-muted">{note}</p>}
      <AgentChat
        storageKey={`agent:customer:${session.userId}`}
        intro="שלום! אני סלי, העוזר של המסעדה. אפשר לבקש ממני לבנות סל, לבדוק איפה חוסכים, או לבדוק מה קורה עם הפניות. הנה כמה רעיונות:"
        suggestions={CUSTOMER_SUGGESTIONS}
        send={customerAgentTurn}
        disabledPlaceholder={access.kind === "locked" ? "העוזר זמין במנוי" : undefined}
        confirm={customerAgentConfirm}
        cancel={customerAgentCancel}
        enabled={enabled}
      />
    </div>
  );
}
