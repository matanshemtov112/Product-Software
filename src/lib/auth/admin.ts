import { redirect } from "next/navigation";
import { overLimit } from "@/lib/rate-limit-guard";
import { requireRole } from "./current";
import type { Session } from "./session";

/**
 * השער היחיד לאזור הניהול. כל דף, layout ופעולה תחת src/app/admin חייבים לעבור כאן כצעד הראשון
 * (בדיקה אוטומטית ב-admin-guard.test.ts נכשלת אם לא). נבדק בשרת מול המסד: תפקיד ADMIN ואימות דו-שלבי פעיל;
 * לא מסתמכים רק על ה-layout או על ה-middleware, כי פעולת שרת אפשר לקרוא ישירות.
 */
export async function requireAdmin(): Promise<Session> {
  return requireRole("ADMIN");
}

/** לפעולות (server actions) באזור הניהול: כמו requireAdmin, ועם הגבלת קצב לכל מנהל */
export async function adminAction(): Promise<Session> {
  const session = await requireRole("ADMIN");
  if (await overLimit("adminActions", session.userId, { userId: session.userId, actor: session.name })) {
    redirect("/admin/busy");
  }
  return session;
}
