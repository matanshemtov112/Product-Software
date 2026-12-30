import { db } from "@/lib/db";
import { appUrl, deliverQueued, queueEmails } from "@/lib/email";

/**
 * התראות על פעילות חשודה: נרשמות ביומן (security.alert) ונשלחות באימייל לכל מנהלי המערכת (ADMIN).
 * כל התראה נשלחת פעם אחת בשעה לכל נושא, כדי לא להציף.
 */
const DEDUPE_MS = 60 * 60_000;
const MINUTE = 60_000;

export interface SecurityEvent {
  action: string;
  userId?: string | null;
  actor?: string | null;
  ip?: string | null;
  details?: unknown;
}

export interface Alert {
  key: string;
  title: string;
  body: string;
}

const count = (where: object, minutes: number) =>
  db.auditLog.count({ where: { ...where, createdAt: { gte: new Date(Date.now() - minutes * MINUTE) } } });

/** האם האירוע (יחד עם מה שקרה לפניו) נראה חשוד; מחזיר את ההתראה או null */
export async function suspicious(e: SecurityEvent): Promise<Alert | null> {
  switch (e.action) {
    case "login.blocked":
      return {
        key: `login-blocked:${e.actor}`,
        title: "ניסיונות כניסה חוזרים נחסמו",
        body: `הכניסה לחשבון ${e.actor ?? ""} נחסמה זמנית אחרי הרבה סיסמאות שגויות (כתובת ${e.ip ?? "לא ידועה"}). ייתכן שמישהו מנסה לנחש סיסמה.`,
      };
    case "login.failed": {
      if (!e.ip) return null;
      const fromIp = await count({ action: "login.failed", ip: e.ip }, 15);
      return fromIp >= 20
        ? {
            key: `login-spray:${e.ip}`,
            title: "הרבה כניסות שנכשלו מאותה כתובת",
            body: `${fromIp} ניסיונות כניסה שנכשלו ב-15 הדקות האחרונות מהכתובת ${e.ip}, לכמה חשבונות. ייתכן ניסיון פריצה.`,
          }
        : null;
    }
    case "login.mfa_failed": {
      if (!e.userId) return null;
      const failed = await count({ action: "login.mfa_failed", userId: e.userId }, 15);
      return failed >= 3
        ? {
            key: `mfa-failed:${e.userId}`,
            title: "סיסמה נכונה אבל קודי אימות שגויים",
            body: `מישהו הזין סיסמה נכונה לחשבון ${e.actor ?? ""} אבל נכשל ${failed} פעמים בקוד האימות הדו-שלבי (כתובת ${e.ip ?? "לא ידועה"}). ייתכן שהסיסמה דלפה.`,
          }
        : null;
    }
    case "register.suspect": {
      const d = (e.details ?? {}) as { business?: string; reason?: string };
      return {
        key: `register-suspect:${e.userId ?? e.actor}`,
        title: "ייתכן שספק נרשם כעסק",
        body: `העסק ${d.business ?? e.actor ?? ""} סומן לבדיקה: ${d.reason ?? ""}. אפשר לבדוק בעמוד המשתמשים בניהול.`,
      };
    }
    case "phone.conflict": {
      const d = (e.details ?? {}) as { phone?: string; otherAccount?: string };
      return {
        key: `phone-conflict:${e.userId}`,
        title: "טלפון של ספק בחשבון עסק (או להפך)",
        body: `${e.actor ?? "משתמש"} ניסה לאמת את הטלפון ${d.phone ?? ""}, שכבר מאומת בחשבון ${d.otherAccount ?? ""} מהצד השני. האימות נחסם.`,
      };
    }
    case "register.blocked_supplier":
      return {
        key: `register-blocked:${e.actor}`,
        title: "ניסיון להירשם כעסק עם ח.פ. של ספק",
        body: `${e.actor ?? "מישהו"} ניסה להירשם כעסק עם ח.פ. של ספק רשום (כתובת ${e.ip ?? "לא ידועה"}). ההרשמה נחסמה.`,
      };
    case "2fa.disabled":
      return {
        key: `2fa-off:${e.userId}`,
        title: "אימות דו-שלבי כובה",
        body: `${e.actor ?? "משתמש"} כיבה את האימות הדו-שלבי בחשבון שלו (כתובת ${e.ip ?? "לא ידועה"}).`,
      };
    case "rate.limited": {
      const kind = (e.details as { kind?: string } | null)?.kind;
      if (kind === "adminActions") {
        return {
          key: `admin-limit:${e.userId}`,
          title: "מנהל מערכת ביצע הרבה פעולות ניהול בזמן קצר",
          body: `החשבון ${e.actor ?? ""} הגיע למגבלת פעולות הניהול ונחסם זמנית (כתובת ${e.ip ?? "לא ידועה"}). אם זה לא אתם, החליפו סיסמה וצאו מכל המכשירים.`,
        };
      }
      if (kind === "cardAttempts") {
        return {
          key: `card-limit:${e.userId}`,
          title: "הרבה ניסיונות תשלום בכרטיס אשראי",
          body: `${e.actor ?? "משתמש"} ניסה הרבה כרטיסים בשעה האחרונה ונחסם זמנית (כתובת ${e.ip ?? "לא ידועה"}). ייתכן ניסיון לבדוק כרטיסים גנובים.`,
        };
      }
      return null;
    }
    case "access.denied": {
      if (!e.userId) return null;
      const denied = await count({ action: "access.denied", userId: e.userId }, 10);
      return denied >= 5
        ? {
            key: `denied:${e.userId}`,
            title: "משתמש מנסה שוב ושוב פעולות שאין לו הרשאה אליהן",
            body: `${e.actor ?? "משתמש"} ניסה ${denied} פעולות בלי הרשאה ב-10 הדקות האחרונות.`,
          }
        : null;
    }
    case "bot.blocked": {
      const bots = await count({ action: "bot.blocked" }, 60);
      return bots >= 30
        ? {
            key: "bot-burst",
            title: "הרבה ניסיונות של בוטים",
            body: `${bots} טפסים נחסמו כחשודים כבוטים בשעה האחרונה (הרשמה או איפוס סיסמה). ההגנה עובדת, אבל כדאי לבדוק מאיפה זה מגיע.`,
          }
        : null;
    }
    case "password.reset_requested": {
      const resets = await count({ action: "password.reset_requested" }, 60);
      return resets >= 20
        ? {
            key: "reset-burst",
            title: "הרבה בקשות לאיפוס סיסמה",
            body: `${resets} בקשות לאיפוס סיסמה בשעה האחרונה. ייתכן ניסיון להשתלט על חשבונות.`,
          }
        : null;
    }
    case "login.success": {
      // כניסה של מנהל מערכת מכתובת שלא נכנס ממנה ב-30 הימים האחרונים
      if (!e.userId || !e.ip) return null;
      const user = await db.user.findUnique({ where: { id: e.userId }, select: { role: true } });
      if (user?.role !== "ADMIN") return null;
      const known = await db.auditLog.count({
        where: {
          action: "login.success",
          userId: e.userId,
          ip: e.ip,
          createdAt: { gte: new Date(Date.now() - 30 * 24 * 60 * MINUTE), lt: new Date(Date.now() - MINUTE) },
        },
      });
      return known === 0
        ? {
            key: `admin-new-ip:${e.userId}:${e.ip}`,
            title: "כניסה לחשבון מנהל מכתובת חדשה",
            body: `${e.actor ?? "מנהל"} נכנס לחשבון מנהל המערכת מהכתובת ${e.ip}, שלא נראתה ב-30 הימים האחרונים. אם זה לא אתם, החליפו סיסמה מיד.`,
          }
        : null;
    }
    default:
      return null;
  }
}

/** בודק אירוע ושולח התראה אם צריך. לא זורק שגיאה: התראה שנכשלה לא עוצרת את הפעולה עצמה */
export async function checkSecurityEvent(e: SecurityEvent) {
  try {
    const alert = await suspicious(e);
    if (alert) await alertAdmins(alert, { ip: e.ip ?? null });
  } catch (err) {
    console.error("security alert failed", err);
  }
}

/**
 * שולח התראה לכל מנהלי המערכת באימייל ורושם אותה ביומן, פעם אחת בשעה לכל נושא (key).
 * משמש גם להתראות אבטחה וגם לתקלות באתר (src/lib/monitoring.ts)
 */
export async function alertAdmins(
  alert: Alert,
  {
    ip = null,
    action = "security.alert",
    link = "/admin/audit?group=security",
    subjectPrefix = "התראת אבטחה",
  }: {
    ip?: string | null;
    action?: string;
    link?: string;
    subjectPrefix?: string;
  } = {},
): Promise<boolean> {
  const recent = await db.auditLog.findFirst({
    where: { action, targetId: alert.key, createdAt: { gte: new Date(Date.now() - DEDUPE_MS) } },
    select: { id: true },
  });
  if (recent) return false;
  await db.auditLog.create({
    data: {
      action,
      targetType: "security",
      targetId: alert.key,
      actor: "מערכת",
      ip,
      details: { title: alert.title, body: alert.body },
    },
  });
  const admins = await db.user.findMany({ where: { role: "ADMIN" }, select: { id: true, email: true } });
  await queueEmails(
    admins.map((a) => ({
      userId: a.id,
      to: a.email,
      kind: "INSTANT",
      subject: `${subjectPrefix}: ${alert.title}`,
      text: `${alert.body}\n\nפרטים ביומן הפעולות: ${appUrl(link)}`,
    })),
  );
  await deliverQueued(10);
  return true;
}
