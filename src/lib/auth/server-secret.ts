/**
 * המפתח לחתימות קטנות (קישור הסרה, חותמת טופס, קוד SMS). בייצור חובה SESSION_SECRET אמיתי:
 * בלעדיו כל אחד היה יכול לחשב את החתימות בעצמו (למשל להסיר משתמשים אחרים מרשימת התפוצה).
 * בפיתוח ובבדיקות יש ערך קבוע, כדי שאפשר יהיה להריץ בלי הגדרות.
 */
export function serverSecret(
  env: Record<string, string | undefined> = process.env,
): string {
  const value = env.SESSION_SECRET;
  if (value && value.length >= 32) return value;
  if (env.NODE_ENV === "production")
    throw new Error("SESSION_SECRET must be set to at least 32 characters");
  return value || "dev-secret";
}
