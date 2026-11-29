import { NextResponse, type NextRequest } from "next/server";
import {
  needsRenewal,
  type Role,
  SESSION_COOKIE,
  sessionCookieOptions,
  signSession,
  verifySession,
} from "@/lib/auth/session";
import { floodCheckRequest } from "@/lib/flood";

const AREAS: { prefix: string; role: Role }[] = [
  { prefix: "/customer", role: "CUSTOMER" },
  { prefix: "/supplier", role: "SUPPLIER" },
  { prefix: "/admin", role: "ADMIN" },
];

export async function middleware(request: NextRequest) {
  // באתר האמיתי (FORCE_HTTPS=1) רק https: בקשה שהגיעה ב-http עוברת לכתובת המאובטחת.
  // לא מופעל אוטומטית, כי במחשב מקומי (http://localhost) זה היה חוסם את האתר
  if (process.env.FORCE_HTTPS === "1" && request.headers.get("x-forwarded-proto") === "http") {
    const secure = request.nextUrl.clone();
    secure.protocol = "https:";
    return NextResponse.redirect(secure, 308);
  }
  // הגבלה כללית לדקה לכל כתובת, נגד הצפה בבקשות (בנוסף למגבלות של כניסה, הרשמה ו-AI)
  // בלי כותרת כתובת אמינה (TRUSTED_IP_HEADER) יש גם מגבלה משותפת, כדי שזיוף כתובות לא יעקוף את ההגבלה
  const flood = floodCheckRequest(request.headers, request.method !== "GET" && request.method !== "HEAD");
  if (flood) {
    return new NextResponse("יותר מדי בקשות. נסו שוב בעוד דקה.", {
      status: 429,
      headers: { "Retry-After": String(flood), "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const area = AREAS.find((a) => request.nextUrl.pathname.startsWith(a.prefix));
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = token ? await verifySession(token) : null;
  if (!area || session?.role === area.role) {
    const response = NextResponse.next();
    // נשארים מחוברים: מי שמשתמש באתר מקבל פעם ביום עוגייה חדשה ל-30 יום, עם אותו מזהה התחברות.
    // ביטול (יציאה, שינוי סיסמה, יציאה מכל המכשירים) עדיין נבדק מול המסד בכל דף ופעולה
    if (session && needsRenewal(session)) {
      response.cookies.set(SESSION_COOKIE, await signSession(session), sessionCookieOptions);
    }
    return response;
  }
  const login = new URL("/login", request.url);
  login.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(login);
}

export const config = {
  // כל הבקשות חוץ מקבצים סטטיים של האתר
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
