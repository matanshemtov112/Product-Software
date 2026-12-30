import { db } from "@/lib/db";
import { assistantAccess, type AccessState, type AgentOrg } from "@/lib/billing/ai";

/**
 * סלי מופיע בפינת המסך רק למי שיש לו את העוזר במלואו: בתקופת ההשקה (העוזר חינם) או עם מנוי.
 * מי שבלי מנוי, גם אם נשארו לו הודעות ניסיון, לא רואה את הכפתור הצף (העוזר עדיין בתפריט).
 */
export function saliAllowed(access: AccessState): boolean {
  return access.kind === "free" || access.kind === "subscribed";
}

export async function saliState(userId: string, org: AgentOrg): Promise<{ allowed: boolean; hidden: boolean }> {
  const [user, access] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { saliHidden: true } }),
    assistantAccess(org),
  ]);
  return { allowed: saliAllowed(access), hidden: user?.saliHidden ?? false };
}
