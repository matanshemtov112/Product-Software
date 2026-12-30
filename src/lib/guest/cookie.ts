import { hostCookieName } from "@/lib/auth/cookie-policy";

/** העוגייה שמחזיקה את מזהה הבדיקה האחרונה של אורח, כדי שרק הדפדפן שבדק יראה את התוצאה ויוכל להמשיך אחרי הרשמה */
export const GUEST_COOKIE = hostCookieName("guest_check");
export const GUEST_HOURS = 24;
