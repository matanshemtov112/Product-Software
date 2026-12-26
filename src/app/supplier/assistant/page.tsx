import { Sali } from "@/components/agent/sali";
import { AgentChat } from "@/components/agent/agent-chat";
import { agentEnabled, NOT_CONFIGURED } from "@/lib/agent/core";
import { accessAllows, accessNote, assistantAccess, lockedText } from "@/lib/billing/ai";
import { supplierForUser } from "@/lib/supplier/catalog";
import { SUPPLIER_INTRO, SUPPLIER_SUGGESTIONS } from "@/lib/agent/supplier/prompt";
import { requireRole } from "@/lib/auth/current";
import { cancelSupplierAction, confirmSupplierAction, sendToSupplierAgent } from "./actions";

export const metadata = { title: "עוזר AI" };

export default async function SupplierAssistant() {
  const session = await requireRole("SUPPLIER");
  const supplier = await supplierForUser(session.userId);
  const access = await assistantAccess({ side: "supplier", orgId: supplier.id });
  const note = accessNote(access);
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Sali size={44} />
          עוזר AI
        </h1>
        <p className="text-sm text-muted">
          שאלו על המחירון, על המיקום מול השוק ועל פניות של לקוחות. העוזר יכול להכין עדכון מחיר או תשובה ללקוח, והם
          נשמרים רק אחרי שתאשרו. העוזר לא רואה מחירים של ספקים אחרים ולא פרטי קשר של לקוחות.
        </p>
      </div>
      {!agentEnabled() && (
        <p className="rounded-lg border border-dashed border-border bg-surface p-4 text-sm text-muted">{NOT_CONFIGURED}</p>
      )}
      {access.kind === "locked" && (
        <p className="rounded-lg border border-accent bg-accent-soft p-4 text-sm">{lockedText("supplier", access.total)}</p>
      )}
      {note && <p className="text-xs text-muted">{note}</p>}
      <AgentChat
        storageKey={`agent:supplier:${session.userId}`}
        intro={SUPPLIER_INTRO}
        suggestions={SUPPLIER_SUGGESTIONS}
        send={sendToSupplierAgent}
        disabledPlaceholder={access.kind === "locked" ? "העוזר זמין במנוי" : undefined}
        confirm={confirmSupplierAction}
        cancel={cancelSupplierAction}
        enabled={agentEnabled() && accessAllows(access)}
        placeholder="מה תרצו לעשות? למשל: אילו מחירים צריך לעדכן?"
      />
    </div>
  );
}
