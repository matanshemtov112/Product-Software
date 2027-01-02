import { createHmac, timingSafeEqual } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { jwtVerify, SignJWT } from "jose";
import { z } from "zod";
import { rateLimit, type Limit } from "@/lib/rate-limit";
import type {
  ActionTool,
  AgentContext,
  AgentHistory,
  AgentMessage,
  AgentTool,
  ConfirmResult,
  DisplayItem,
  TurnResult,
} from "./types";

export const AGENT_MODEL = "claude-opus-5-5";

/** כמה סבבים של כלים מותר בתור אחד, כדי שהסוכן לא ירוץ בלי סוף */
export const MAX_STEPS = 8;
/** גודל מרבי של השיחה שנשלחת למודל (בתווים); מעבר לזה ההודעות הישנות נזרקות */
export const MAX_HISTORY_CHARS = 60_000;
/** אורך מרבי של הודעה אחת לעוזר (תווים): שאלות קצרות וענייניות */
export const MAX_MESSAGE_CHARS = 500;

function envInt(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

/**
 * כמה הודעות מותר לשלוח לעוזר: כל הודעה עולה כסף, והעוזר נועד לשאלות עבודה ולא לשיחה ארוכה.
 * לכל משתמש בשעה וביום, ולכל העסק יחד ביום. אפשר לשנות במשתני סביבה.
 */
export function agentLimits(): { userHour: Limit; userDay: Limit; orgDay: Limit } {
  const hour = 60 * 60_000;
  const day = 24 * hour;
  return {
    userHour: { max: envInt("AGENT_MAX_PER_HOUR", 15), windowMs: hour },
    userDay: { max: envInt("AGENT_MAX_PER_DAY", 40), windowMs: day },
    orgDay: { max: envInt("AGENT_MAX_PER_BUSINESS_DAY", 120), windowMs: day },
  };
}

/** בודק את כל המגבלות; מחזיר הודעה למשתמש כשעבר אחת מהן */
async function limitMessage(userKey: string, orgKey: string | undefined): Promise<string | null> {
  const l = agentLimits();
  if (!(await rateLimit.hit(`agent:${userKey}`, l.userHour))) {
    const minutes = await rateLimit.retryMinutes(`agent:${userKey}`, l.userHour);
    return `הגעתם למספר ההודעות לעוזר בשעה (${l.userHour.max}). אפשר לשאול שוב בעוד ${minutes} דקות.`;
  }
  if (!(await rateLimit.hit(`agent-day:${userKey}`, l.userDay))) {
    return `הגעתם למספר ההודעות לעוזר ביום (${l.userDay.max}). אפשר להמשיך מחר, וכל הדפים באתר ממשיכים לעבוד כרגיל.`;
  }
  if (orgKey && !(await rateLimit.hit(`agent-org:${orgKey}`, l.orgDay))) {
    return "העסק שלכם הגיע למספר ההודעות לעוזר להיום. אפשר להמשיך מחר, וכל הדפים באתר ממשיכים לעבוד כרגיל.";
  }
  return null;
}
/** כמה זמן כרטיס אישור בתוקף */
const PENDING_TTL = "30m";

export const NOT_CONFIGURED =
  "העוזר עוד לא מחובר: צריך להגדיר מפתח ANTHROPIC_API_KEY בהגדרות השרת. בינתיים אפשר להשתמש בכל הדפים כרגיל.";

export function agentEnabled() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

type CreateParams = Anthropic.Beta.MessageCreateParamsNonStreaming;
/** הקריאה למודל; בבדיקות מחליפים אותה בפונקציה מדומה */
export type ModelCall = (params: CreateParams) => Promise<Anthropic.Beta.BetaMessage>;

const defaultCall: ModelCall = (params) => new Anthropic().beta.messages.create(params);

const messageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.union([z.string(), z.array(z.object({ type: z.string() }).passthrough())]),
  sig: z.string().max(100),
});
const historySchema = z.array(messageSchema).max(400);

/** מי מחזיק בשיחה: החתימה קשורה למשתמש ולצד, כך ששיחה של אחד לא עוברת לאחר */
export interface HistoryOwner {
  side: string;
  userId: string;
}

function messageSig(owner: HistoryOwner, role: string, content: unknown) {
  return createHmac("sha256", secret())
    .update(`agent-history\n${owner.side}\n${owner.userId}\n${JSON.stringify([role, content])}`)
    .digest("base64url");
}

/** חותם על הודעה שהשרת הוסיף לשיחה */
export function signMessage(owner: HistoryOwner, message: Anthropic.Beta.BetaMessageParam): AgentMessage {
  return { ...message, sig: messageSig(owner, message.role, message.content) } as AgentMessage;
}

function validSig(owner: HistoryOwner, m: z.infer<typeof messageSchema>) {
  const expected = Buffer.from(messageSig(owner, m.role, m.content));
  const given = Buffer.from(m.sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** ההודעות כמו שהן נשלחות למודל, בלי החתימות */
function forModel(history: AgentHistory): Anthropic.Beta.BetaMessageParam[] {
  return history.map((m) => {
    const copy: AgentMessage = { ...m };
    delete copy.sig;
    return copy;
  });
}

/** שיחה ארוכה מדי: זורקים הודעות ישנות, ומתחילים תמיד בהודעה שהמשתמש כתב */
function trimHistory(history: AgentHistory): AgentHistory {
  let start = 0;
  const size = (from: number) => JSON.stringify(history.slice(from)).length;
  while (start < history.length && size(start) > MAX_HISTORY_CHARS) {
    start++;
    while (start < history.length && typeof history[start].content !== "string") start++;
  }
  return history.slice(start);
}

/**
 * בודק את השיחה שהגיעה מהדפדפן: מבנה תקין, וכל הודעה חתומה על ידי השרת לאותו משתמש ולאותו צד.
 * הודעה שלא נחתמה (שתולה או ששונתה) פוסלת את כל השיחה.
 */
export function parseHistory(raw: unknown, owner: HistoryOwner): AgentHistory | null {
  const parsed = historySchema.safeParse(raw);
  if (!parsed.success) return null;
  if (!parsed.data.every((m) => validSig(owner, m))) return null;
  return trimHistory(parsed.data as AgentHistory);
}

function secret(): Uint8Array {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("SESSION_SECRET must be set to at least 32 characters");
  return new TextEncoder().encode(value);
}

/** פעולות שכבר בוצעו (כדי שלחיצה כפולה על "אישור" לא תבצע פעמיים). מספיק לשרת אחד בפיילוט */
const g = globalThis as unknown as { __agentUsed?: Map<string, number> };
const used: Map<string, number> = (g.__agentUsed ??= new Map());

function markUsed(id: string) {
  const now = Date.now();
  for (const [k, t] of used) if (now - t > 60 * 60_000) used.delete(k);
  if (used.has(id)) return false;
  used.set(id, now);
  return true;
}

interface PendingPayload {
  side: string;
  userId: string;
  tool: string;
  input: unknown;
}

export async function signPending(payload: PendingPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience("agent-action")
    .setJti(crypto.randomUUID())
    .setIssuedAt()
    .setExpirationTime(PENDING_TTL)
    .sign(secret());
}

async function verifyPending(token: string) {
  try {
    const { payload } = await jwtVerify(token, secret(), { audience: "agent-action" });
    const { side, userId, tool, input, jti } = payload as Partial<PendingPayload> & { jti?: string };
    if (typeof side !== "string" || typeof userId !== "string" || typeof tool !== "string" || !jti) return null;
    return { side, userId, tool, input, jti };
  } catch {
    return null;
  }
}

function textOf(content: Anthropic.Beta.BetaContentBlock[]) {
  return content
    .flatMap((b) => (b.type === "text" ? [b.text] : []))
    .join("\n")
    .trim();
}

export interface RunOptions<Org> {
  /** "customer" או "supplier": נכנס לחתימה של פעולות שממתינות לאישור */
  side: string;
  system: string;
  tools: AgentTool<Org>[];
  ctx: AgentContext<Org>;
  history: AgentHistory;
  userText: string;
  /** מפתח להגבלת קצב (למשל לפי משתמש) */
  limitKey: string;
  /** מפתח להגבלה של העסק כולו (כל המשתמשים שלו יחד) */
  orgLimitKey?: string;
  effort?: "low" | "medium" | "high";
  call?: ModelCall;
  /** נקרא פעם אחת בסוף התור, אם המודל נקרא בכלל: כמה טוקנים התור עלה (לספירת שימוש ותמחור) */
  onUsage?: (usage: AgentTurnUsage) => Promise<void>;
}

/** סכום הטוקנים של כל הקריאות למודל בתור אחד */
export interface AgentTurnUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

export function addUsage(total: AgentTurnUsage, usage: Anthropic.Beta.BetaUsage | null | undefined) {
  if (!usage) return;
  total.inputTokens += usage.input_tokens ?? 0;
  total.outputTokens += usage.output_tokens ?? 0;
  total.cacheReadTokens += usage.cache_read_input_tokens ?? 0;
  total.cacheWriteTokens += usage.cache_creation_input_tokens ?? 0;
}

/**
 * תור אחד בשיחה: ההודעה של המשתמש, ואז לולאה של המודל והכלים עד שיש תשובה.
 * כלים שמשנים משהו לא רצים כאן: הם הופכים לכרטיס אישור.
 */
export async function runAgent<Org>(opts: RunOptions<Org>): Promise<TurnResult> {
  const usage: AgentTurnUsage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };
  const calls = { count: 0 };
  try {
    return await runTurn(opts, usage, calls);
  } finally {
    if (calls.count > 0 && opts.onUsage) {
      try {
        await opts.onUsage(usage);
      } catch (error) {
        console.error("agent usage callback failed", error);
      }
    }
  }
}

async function runTurn<Org>(
  opts: RunOptions<Org>,
  usage: AgentTurnUsage,
  calls: { count: number },
): Promise<TurnResult> {
  const { side, system, tools, ctx, limitKey } = opts;
  const owner: HistoryOwner = { side, userId: ctx.userId };
  const text = opts.userText.trim().slice(0, MAX_MESSAGE_CHARS);
  const display: DisplayItem[] = [];
  if (!text) return { history: opts.history, display };
  if (!opts.call && !agentEnabled()) return { history: opts.history, display: [{ type: "error", text: NOT_CONFIGURED }] };
  // ההגבלה נבדקת לפני הקריאה למודל (בעבר הבדיקה לא חיכתה לתשובה מהמסד, וההגבלה לא עבדה בכלל)
  const limited = await limitMessage(limitKey, opts.orgLimitKey);
  if (limited) return { history: opts.history, display: [{ type: "error", text: limited }] };

  const history: AgentHistory = [...opts.history, signMessage(owner, { role: "user", content: text })];
  const call = opts.call ?? defaultCall;
  const byName = new Map(tools.map((t) => [t.name, t]));
  const toolDefs: Anthropic.Beta.BetaTool[] = tools.map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: t.input_schema,
  }));

  for (let step = 0; step < MAX_STEPS; step++) {
    let response: Anthropic.Beta.BetaMessage;
    try {
      response = await call({
        model: AGENT_MODEL,
        max_tokens: 16000,
        // אם המודל מסרב מסיבות בטיחות, ה-API מריץ את הבקשה על מודל חלופי באותה קריאה
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        cache_control: { type: "ephemeral" },
        output_config: { effort: opts.effort ?? "medium" },
        system,
        tools: toolDefs,
        messages: forModel(history),
      });
    } catch (error) {
      return { history: opts.history, display: [...display, { type: "error", text: errorText(error) }] };
    }
    calls.count++;
    addUsage(usage, response.usage);

    history.push(signMessage(owner, { role: "assistant", content: response.content }));
    const said = textOf(response.content);
    if (said) display.push({ type: "text", text: said });

    if (response.stop_reason === "refusal") {
      display.push({ type: "error", text: "העוזר לא יכול לעזור בבקשה הזו. נסו לנסח אחרת." });
      return { history, display };
    }
    if (response.stop_reason === "pause_turn") continue;
    if (response.stop_reason !== "tool_use") {
      if (response.stop_reason === "max_tokens") display.push({ type: "error", text: "התשובה נקטעה. נסו לשאול שאלה קצרה יותר." });
      return { history, display };
    }

    const uses = response.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
    const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    for (const use of uses) {
      const out = await runTool(side, byName.get(use.name), ctx, use.input);
      if (out.display) display.push(out.display);
      results.push({ type: "tool_result", tool_use_id: use.id, content: out.text, is_error: out.isError || undefined });
    }
    history.push(signMessage(owner, { role: "user", content: results }));
  }

  display.push({ type: "error", text: "העוזר עבד על זה יותר מדי זמן ועצר. נסו לחלק את הבקשה לשלבים." });
  return { history, display };
}

async function runTool<Org>(
  side: string,
  tool: AgentTool<Org> | undefined,
  ctx: AgentContext<Org>,
  rawInput: unknown,
): Promise<{ text: string; isError?: boolean; display?: DisplayItem }> {
  if (!tool) return { text: "Unknown tool.", isError: true };
  const parsed = tool.input.safeParse(rawInput);
  if (!parsed.success) {
    return { text: `Invalid input: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`, isError: true };
  }
  const denied = tool.allowed ? await tool.allowed(ctx) : null;
  if (denied) return { text: `Not allowed for this user: ${denied}`, isError: true, display: { type: "error", text: denied } };
  try {
    if (tool.kind === "read") {
      const out = await tool.run(ctx, parsed.data);
      return { text: out.text, display: out.summary ? { type: "tool", summary: out.summary, link: out.link } : undefined };
    }
    const card = await tool.describe(ctx, parsed.data);
    if ("error" in card) return { text: `Cannot do this: ${card.error}`, isError: true };
    const token = await signPending({ side, userId: ctx.userId, tool: tool.name, input: parsed.data });
    return {
      text:
        "Not done yet. The user now sees a confirmation card with these details and must press the approve button. " +
        "Do not call this tool again for the same request. Tell the user briefly what will happen and that they need to approve it. " +
        `Card: ${card.title}. ${card.lines.join(" | ")}`,
      display: { type: "pending", action: { token, card } },
    };
  } catch (error) {
    console.error("agent tool failed", tool.name, error);
    return { text: "The tool failed with an internal error. Tell the user to try again or use the regular page.", isError: true };
  }
}

/**
 * המשתמש לחץ "אישור" בכרטיס: בודקים את החתימה, שהכרטיס של המשתמש הזה ובצד הזה,
 * שלא בוצע כבר, ומריצים את הפעולה מחדש עם כל הבדיקות שלה.
 */
export async function confirmAction<Org>(opts: {
  side: string;
  token: string;
  tools: AgentTool<Org>[];
  ctx: AgentContext<Org>;
}): Promise<ConfirmResult> {
  const owner: HistoryOwner = { side: opts.side, userId: opts.ctx.userId };
  const result = (ok: boolean, summary: string, note: string, link?: ConfirmResult["link"]): ConfirmResult => ({
    ok,
    summary,
    link,
    note,
    message: signMessage(owner, { role: "user", content: note }),
  });
  const fail = (summary: string) => result(false, summary, `[הפעולה לא בוצעה: ${summary}]`);
  const pending = await verifyPending(opts.token);
  if (!pending || pending.side !== opts.side || pending.userId !== opts.ctx.userId) {
    return fail("האישור פג או לא תקין. בקשו מהעוזר שוב.");
  }
  const tool = opts.tools.find((t) => t.name === pending.tool);
  if (!tool || tool.kind !== "action") return fail("הפעולה לא קיימת.");
  const parsed = tool.input.safeParse(pending.input);
  if (!parsed.success) return fail("הפרטים של הפעולה לא תקינים.");
  const denied = tool.allowed ? await tool.allowed(opts.ctx) : null;
  if (denied) return fail(denied);
  if (!markUsed(pending.jti)) return fail("הפעולה הזו כבר בוצעה.");
  try {
    const out = await (tool as ActionTool<Org>).execute(opts.ctx, parsed.data);
    return result(true, out.summary ?? "בוצע", `[המשתמש אישר את הפעולה והיא בוצעה. ${out.text}]`, out.link);
  } catch (error) {
    // פעולה שנכשלה אפשר לנסות שוב
    used.delete(pending.jti);
    console.error("agent action failed", tool.name, error);
    return fail("משהו השתבש. נסו שוב או השתמשו בדף הרגיל.");
  }
}

/** המשתמש לחץ "ביטול": רק הערה חתומה להיסטוריה */
export function cancelNote(owner: HistoryOwner, title: string): AgentMessage {
  return signMessage(owner, { role: "user", content: `[המשתמש ביטל את הפעולה "${title}". אל תבצע אותה בלי בקשה חדשה.]` });
}

function errorText(error: unknown) {
  if (error instanceof Anthropic.AuthenticationError) return "מפתח ה-API של Claude לא תקין. צריך לבדוק אותו בהגדרות השרת.";
  if (error instanceof Anthropic.RateLimitError) return "יש עומס כרגע. נסו שוב בעוד דקה.";
  if (error instanceof Anthropic.BadRequestError) {
    console.error("agent bad request", error.message);
    return "השיחה ארוכה או לא תקינה. התחילו שיחה חדשה.";
  }
  if (error instanceof Anthropic.APIError) {
    console.error("agent call failed", error.status, error.message);
    return "העוזר לא זמין כרגע. נסו שוב בעוד כמה דקות.";
  }
  console.error("agent call failed", error);
  return "העוזר לא זמין כרגע. נסו שוב בעוד כמה דקות.";
}

/** עוזר קטן לכלים: JSON קומפקטי למודל */
export function json(value: unknown) {
  return JSON.stringify(value);
}
