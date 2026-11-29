import { db } from "@/lib/db";
import { alertAdmins } from "@/lib/security-alerts";

/**
 * מעקב תקלות: כל שגיאת שרת נרשמת ביומן (app.error, בלי פרטים אישיים), ומנהלי המערכת מקבלים אימייל
 * על תקלה בדף או בפעולה, פעם בשעה לכל דף. ריבוי תקלות בכל האתר מקבל התראה משלו.
 */
const MINUTE = 60_000;
export const ERROR_BURST = 10;

export interface ErrorInfo {
  message: string;
  digest?: string;
  path: string;
  method?: string;
  kind?: string;
}

/** כתובת בלי פרמטרים (שעלולים להכיל מידע אישי) ובלי מזהים, כדי לקבץ תקלות לפי דף */
export function routeKey(path: string): string {
  const clean = path.split("?")[0] || "/";
  return clean
    .split("/")
    .map((part) =>
      /^[a-z0-9]{20,}$/i.test(part) || /^\d+$/.test(part) || /^[0-9a-f-]{32,36}$/i.test(part) ? ":id" : part,
    )
    .join("/")
    .slice(0, 120);
}

export async function reportServerError(info: ErrorInfo): Promise<void> {
  try {
    const route = routeKey(info.path);
    const message = info.message.slice(0, 300);
    await db.auditLog.create({
      data: {
        action: "app.error",
        targetType: "route",
        targetId: route,
        actor: "מערכת",
        details: { message, digest: info.digest ?? null, method: info.method ?? null, kind: info.kind ?? null },
      },
    });
    const total = await db.auditLog.count({
      where: { action: "app.error", createdAt: { gte: new Date(Date.now() - 10 * MINUTE) } },
    });
    const options = { action: "app.alert", link: "/admin/audit?group=errors", subjectPrefix: "תקלה באתר" };
    if (total >= ERROR_BURST) {
      await alertAdmins(
        {
          key: "errors-burst",
          title: "הרבה תקלות באתר",
          body: `${total} תקלות שרת ב-10 הדקות האחרונות. ייתכן שהאתר או המסד לא תקינים.`,
        },
        options,
      );
    }
    await alertAdmins(
      {
        key: `error:${route}`,
        title: `תקלה בדף ${route}`,
        body: `משתמש נתקל בתקלה בדף ${route}.\nהודעה: ${message}${info.digest ? `\nמזהה: ${info.digest}` : ""}`,
      },
      options,
    );
  } catch (e) {
    console.error("error report failed", e);
  }
}
