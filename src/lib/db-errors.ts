/** שגיאת Prisma על ערך כפול בשדה ייחודי (למשל אימייל שכבר רשום, כששתי הרשמות מגיעות באותו רגע) */
export function isUniqueViolation(e: unknown, field?: string): boolean {
  const err = e as { code?: string; meta?: { target?: unknown } };
  if (err?.code !== "P2002") return false;
  if (!field) return true;
  const target = err.meta?.target;
  return Array.isArray(target) ? target.includes(field) : String(target ?? "").includes(field);
}
