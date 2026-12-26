import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";
import { israelDay } from "@/lib/notifications";
import { estimateCostUsd, freeMessagesPerMonth, PLAN_OF, type AgentSide } from "@/lib/billing/ai";
import { SETTINGS, settingOn } from "@/lib/site-settings";
import { setAssistantSubscription, toggleSetting } from "./actions";

const WINDOW_DAYS = 30;

interface Row {
  side: AgentSide;
  orgId: string;
  name: string;
  messages: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  subscribed: boolean;
}

const num = (n: number) => n.toLocaleString("he-IL");

/**
 * עוזר ה-AI בניהול: המתג שהופך אותו לבתשלום, השימוש של כל עסק ב-30 הימים האחרונים
 * (כדי לדעת כמה הוא עולה ולתמחר אותו), ונתינה או ביטול של מנוי ידני
 */
export async function AssistantSection() {
  await requireAdmin();
  const paid = await settingOn("aiAssistantsPaid");
  const since = israelDay(new Date(Date.now() - WINDOW_DAYS * 24 * 3600_000));
  const now = new Date();
  const [usage, subs] = await Promise.all([
    db.agentUsage.groupBy({
      by: ["side", "customerId", "supplierId"],
      where: { day: { gte: since } },
      _sum: { messages: true, inputTokens: true, outputTokens: true, cacheReadTokens: true, cacheWriteTokens: true },
    }),
    db.subscription.findMany({
      where: {
        plan: { in: Object.values(PLAN_OF) },
        OR: [{ renewsAt: null }, { renewsAt: { gt: now } }],
      },
      select: { customerId: true, supplierId: true, plan: true },
    }),
  ]);
  const customerIds = [
    ...new Set([
      ...usage.flatMap((u) => (u.customerId ? [u.customerId] : [])),
      ...subs.flatMap((s) => (s.customerId ? [s.customerId] : [])),
    ]),
  ];
  const supplierIds = [
    ...new Set([
      ...usage.flatMap((u) => (u.supplierId ? [u.supplierId] : [])),
      ...subs.flatMap((s) => (s.supplierId ? [s.supplierId] : [])),
    ]),
  ];
  const [customers, suppliers] = await Promise.all([
    db.customer.findMany({ where: { id: { in: customerIds } }, select: { id: true, businessName: true } }),
    db.supplier.findMany({ where: { id: { in: supplierIds } }, select: { id: true, companyName: true } }),
  ]);
  const names = new Map<string, string>([
    ...customers.map((c) => [`customer:${c.id}`, c.businessName] as const),
    ...suppliers.map((s) => [`supplier:${s.id}`, s.companyName] as const),
  ]);
  const subscribed = new Set(
    subs.flatMap((s) => [
      ...(s.customerId && s.plan === PLAN_OF.customer ? [`customer:${s.customerId}`] : []),
      ...(s.supplierId && s.plan === PLAN_OF.supplier ? [`supplier:${s.supplierId}`] : []),
    ]),
  );
  const rows = new Map<string, Row>();
  const rowFor = (side: AgentSide, orgId: string): Row => {
    const key = `${side}:${orgId}`;
    let row = rows.get(key);
    if (!row) {
      row = {
        side,
        orgId,
        name: names.get(key) ?? "(נמחק)",
        messages: 0,
        inputTokens: 0,
        outputTokens: 0,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        subscribed: subscribed.has(key),
      };
      rows.set(key, row);
    }
    return row;
  };
  for (const u of usage) {
    const side: AgentSide = u.side === "supplier" ? "supplier" : "customer";
    const orgId = side === "supplier" ? u.supplierId : u.customerId;
    if (!orgId) continue;
    const row = rowFor(side, orgId);
    row.messages += u._sum.messages ?? 0;
    row.inputTokens += u._sum.inputTokens ?? 0;
    row.outputTokens += u._sum.outputTokens ?? 0;
    row.cacheReadTokens += u._sum.cacheReadTokens ?? 0;
    row.cacheWriteTokens += u._sum.cacheWriteTokens ?? 0;
  }
  for (const key of subscribed) {
    const [side, orgId] = key.split(":") as [AgentSide, string];
    rowFor(side, orgId);
  }
  const list = [...rows.values()].sort((a, b) => b.messages - a.messages);
  const totals = list.reduce(
    (t, r) => ({
      messages: t.messages + r.messages,
      inputTokens: t.inputTokens + r.inputTokens,
      outputTokens: t.outputTokens + r.outputTokens,
      cacheReadTokens: t.cacheReadTokens + r.cacheReadTokens,
      cacheWriteTokens: t.cacheWriteTokens + r.cacheWriteTokens,
    }),
    { messages: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
  );
  const totalCost = estimateCostUsd(totals);
  const free = freeMessagesPerMonth();

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex max-w-2xl flex-col gap-1">
          <h2 className="text-lg font-semibold">{SETTINGS.aiAssistantsPaid.label}</h2>
          <p className="text-sm text-muted">
            כבוי: העוזר חינם לכל המסעדות והספקים (תקופת הפיילוט). פועל: העוזר פתוח בלי הגבלה רק למי שיש לו מנוי (ספק:{" "}
            {PLAN_OF.supplier}, מסעדה: {PLAN_OF.customer}), {free > 0
              ? `וכל השאר מקבלים ${num(free)} הודעות חינם בחודש לכל עסק (לפי AI_FREE_MESSAGES בשרת). `
              : "ומי שאין לו מנוי לא יכול להשתמש בעוזר בכלל. "}
            עד שיחובר חיוב באשראי, נותנים מנוי כאן בטבלה.
          </p>
        </div>
        <form action={toggleSetting} className="flex items-center gap-3">
          <input type="hidden" name="key" value="aiAssistantsPaid" />
          <input type="hidden" name="on" value={paid ? "0" : "1"} />
          <span
            className={`rounded-full px-3 py-1 text-sm font-medium ${paid ? "bg-accent-soft text-accent-text" : "bg-good-soft text-good"}`}
          >
            {paid ? "בתשלום" : "חינם"}
          </span>
          <button
            className={`rounded-full px-4 py-2 text-sm font-medium ${paid ? "border border-border hover:bg-sand" : "bg-accent text-accent-ink hover:bg-accent-strong"}`}
          >
            {paid ? "להחזיר לחינם" : "להפעיל תשלום"}
          </button>
        </form>
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="font-semibold">שימוש ב-{WINDOW_DAYS} הימים האחרונים</h3>
        <p className="text-sm text-muted">
          סך הכול {num(totals.messages)} הודעות,{" "}
          {num(totals.inputTokens + totals.cacheReadTokens + totals.cacheWriteTokens)} טוקנים שנשלחו ו-
          {num(totals.outputTokens)} שהתקבלו.{" "}
          {totalCost === null
            ? "כדי לראות עלות משוערת, הגדירו בשרת את AI_PRICE_INPUT_PER_MTOK ו-AI_PRICE_OUTPUT_PER_MTOK (דולר למיליון טוקנים, מדף המחירים של Anthropic)."
            : `עלות משוערת: $${totalCost.toFixed(2)}.`}
        </p>
      </div>
      {list.length === 0 ? (
        <p className="text-sm text-muted">עוד אין שימוש בעוזר.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-muted">
              <tr className="border-b border-border">
                <th className="py-2 text-start font-medium">עסק</th>
                <th className="py-2 text-start font-medium">צד</th>
                <th className="py-2 text-start font-medium">הודעות</th>
                <th className="py-2 text-start font-medium">עלות משוערת</th>
                <th className="py-2 text-start font-medium">מנוי</th>
              </tr>
            </thead>
            <tbody>
              {list.map((r) => {
                const cost = estimateCostUsd(r);
                return (
                  <tr key={`${r.side}:${r.orgId}`} className="border-b border-border last:border-0">
                    <td className="py-2">{r.name}</td>
                    <td className="py-2">{r.side === "supplier" ? "ספק" : "מסעדה"}</td>
                    <td className="py-2">{num(r.messages)}</td>
                    <td className="py-2">{cost === null ? "—" : `$${cost.toFixed(2)}`}</td>
                    <td className="py-2">
                      <form action={setAssistantSubscription} className="flex items-center gap-2">
                        <input type="hidden" name="side" value={r.side} />
                        <input type="hidden" name="orgId" value={r.orgId} />
                        <input type="hidden" name="on" value={r.subscribed ? "0" : "1"} />
                        {r.subscribed && <span className="text-good">{PLAN_OF[r.side]} פעיל</span>}
                        <button className="rounded-full border border-border px-3 py-1 text-xs hover:bg-sand">
                          {r.subscribed ? "ביטול מנוי" : "לתת מנוי"}
                        </button>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
