import { db } from "@/lib/db";
import { israelDay } from "@/lib/notifications";
import { settingOn } from "@/lib/site-settings";
import { customerSubscribed, supplierSubscribed, type Feature } from "./plans";

/**
 * עוזר ה-AI: חינם בפיילוט, ומוכן לתשלום אחריו.
 *
 * - כל עוד מנהל המערכת לא הפעיל "עוזר AI בתשלום" (/admin/settings), העוזר פתוח לכולם.
 * - אחרי שמפעילים: מי שיש לו מנוי פעיל (Subscription: ספק Pro/Enterprise, מסעדה Premium) משתמש בלי הגבלה,
 *   וכל השאר לא יכולים להשתמש בעוזר בכלל (החלטת בעל המערכת, 26.12.2026). אפשר בכל זאת לתת הודעות
 *   חינם בחודש דרך AI_FREE_MESSAGES בשרת (ברירת מחדל 0).
 * - כל הודעה נספרת בטבלת AgentUsage, יחד עם הטוקנים, כדי לדעת כמה העוזר עולה ולתמחר אותו.
 */

export type AgentSide = "customer" | "supplier";

export const FEATURE_OF: Record<AgentSide, Feature> = {
  customer: "customerAssistant",
  supplier: "supplierAssistant",
};

/** שם המנוי שנותנים מהניהול לכל צד */
export const PLAN_OF: Record<AgentSide, string> = { customer: "Premium", supplier: "Pro" };

export const DEFAULT_FREE_MESSAGES = 0;

export function freeMessagesPerMonth(env: Record<string, string | undefined> = process.env): number {
  const raw = env.AI_FREE_MESSAGES;
  if (raw === undefined || raw.trim() === "") return DEFAULT_FREE_MESSAGES;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : DEFAULT_FREE_MESSAGES;
}

/** החודש בשעון ישראל, YYYY-MM */
export function israelMonth(now = new Date()): string {
  return israelDay(now).slice(0, 7);
}

export type AccessState =
  /** תקופת הפיילוט: חינם לכולם */
  | { kind: "free" }
  /** יש מנוי פעיל */
  | { kind: "subscribed" }
  /** בתשלום, בלי מנוי: עוד נשארו הודעות חינם החודש */
  | { kind: "trial"; left: number; total: number }
  /** בתשלום, בלי מנוי, ונגמרו ההודעות החינמיות */
  | { kind: "locked"; total: number };

/** ההחלטה עצמה (פונקציה טהורה, לבדיקות) */
export function decideAccess(input: {
  paid: boolean;
  subscribed: boolean;
  usedThisMonth: number;
  freePerMonth: number;
}): AccessState {
  if (!input.paid) return { kind: "free" };
  if (input.subscribed) return { kind: "subscribed" };
  const left = Math.max(0, input.freePerMonth - input.usedThisMonth);
  return left > 0 ? { kind: "trial", left, total: input.freePerMonth } : { kind: "locked", total: input.freePerMonth };
}

export function accessAllows(state: AccessState): boolean {
  return state.kind !== "locked";
}

export interface AgentOrg {
  side: AgentSide;
  /** המסעדה (customerId) או הספק (supplierId) */
  orgId: string;
}

/** כמה הודעות העסק כולו שלח לעוזר החודש (כל המשתמשים שלו) */
export async function messagesThisMonth(org: AgentOrg, now = new Date()): Promise<number> {
  const month = israelMonth(now);
  const where =
    org.side === "customer"
      ? { side: "customer", customerId: org.orgId, day: { startsWith: month } }
      : { side: "supplier", supplierId: org.orgId, day: { startsWith: month } };
  const sum = await db.agentUsage.aggregate({ where, _sum: { messages: true } });
  return sum._sum.messages ?? 0;
}

export async function assistantAccess(org: AgentOrg, now = new Date()): Promise<AccessState> {
  const paid = await settingOn("aiAssistantsPaid");
  if (!paid) return { kind: "free" };
  const feature = FEATURE_OF[org.side];
  const subscribed =
    org.side === "customer"
      ? await customerSubscribed(org.orgId, feature, now)
      : await supplierSubscribed(org.orgId, feature, now);
  if (subscribed) return { kind: "subscribed" };
  return decideAccess({
    paid,
    subscribed,
    usedThisMonth: await messagesThisMonth(org, now),
    freePerMonth: freeMessagesPerMonth(),
  });
}

/** ההודעה שמוצגת במקום תשובה למי שאין לו מנוי (או שנגמרו לו ההודעות החינמיות) */
export function lockedText(side: AgentSide, total: number): string {
  const who = side === "customer" ? "המסעדה" : "הספק";
  const free = total > 0 ? `נוצלו כל ההודעות החינמיות של החודש (${total}). ` : "";
  return `${free}העוזר זמין עכשיו במנוי בתשלום. כדי להמשיך, פנו אלינו להפעלת מנוי ל${who}. כל שאר האתר ממשיך לעבוד כרגיל.`;
}

/** שורה קצרה מעל הצ׳אט, לפי המצב */
export function accessNote(state: AccessState): string | null {
  switch (state.kind) {
    case "free":
      return "כאן כדי לחסוך לך זמן וכסף.";
    case "subscribed":
      return null;
    case "trial":
      return `נשארו לכם ${state.left} מתוך ${state.total} הודעות חינם החודש. אחר כך העוזר זמין במנוי.`;
    case "locked":
      return null;
  }
}

export interface TurnUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

/** רישום הודעה אחת לעוזר והטוקנים שהיא עלתה. שגיאה ברישום לא מפילה את השיחה */
export async function recordAgentUsage(
  input: { userId: string; side: AgentSide; customerId?: string; supplierId?: string },
  usage: TurnUsage,
  now = new Date(),
) {
  const day = israelDay(now);
  const add = {
    messages: { increment: 1 },
    inputTokens: { increment: usage.inputTokens },
    outputTokens: { increment: usage.outputTokens },
    cacheReadTokens: { increment: usage.cacheReadTokens },
    cacheWriteTokens: { increment: usage.cacheWriteTokens },
  };
  try {
    await db.agentUsage.upsert({
      where: { userId_side_day: { userId: input.userId, side: input.side, day } },
      create: {
        userId: input.userId,
        side: input.side,
        customerId: input.customerId ?? null,
        supplierId: input.supplierId ?? null,
        day,
        messages: 1,
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        cacheReadTokens: usage.cacheReadTokens,
        cacheWriteTokens: usage.cacheWriteTokens,
      },
      update: add,
    });
  } catch (error) {
    console.error("agent usage not recorded", error);
  }
}

/**
 * הערכת עלות בדולרים לפי מחירי המודל שהמנהל מגדיר (AI_PRICE_INPUT_PER_MTOK, AI_PRICE_OUTPUT_PER_MTOK,
 * דולר למיליון טוקנים, מתוך דף המחירים של Anthropic). בלי מחירים מוגדרים אין הערכה.
 * קריאה מהמטמון ושמירה למטמון מחושבות לפי היחס המקובל: 0.1 ו-1.25 ממחיר הקלט
 */
export function estimateCostUsd(
  usage: TurnUsage,
  env: Record<string, string | undefined> = process.env,
): number | null {
  const input = Number(env.AI_PRICE_INPUT_PER_MTOK);
  const output = Number(env.AI_PRICE_OUTPUT_PER_MTOK);
  if (!env.AI_PRICE_INPUT_PER_MTOK || !env.AI_PRICE_OUTPUT_PER_MTOK || !(input >= 0) || !(output >= 0)) return null;
  return (
    (usage.inputTokens * input +
      usage.outputTokens * output +
      usage.cacheReadTokens * input * 0.1 +
      usage.cacheWriteTokens * input * 1.25) /
    1_000_000
  );
}
