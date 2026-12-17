import { NextResponse, type NextRequest } from "next/server";
import {
  needsRenewal,
  type Role,
  SESSION_COOKIE,
  sessionCookieOptionsFor,
  signSession,
  verifySession,
} from "@/lib/auth/session";
import { crossSiteWrite } from "@/lib/csrf";
import { floodCheckRequest, isPrefetch } from "@/lib/flood";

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
  // הגנת CSRF: בקשת כתיבה (טופס, פעולה) שמגיעה מאתר אחר נחסמת לפני שהיא מגיעה לקוד, גם אם יש עוגיית התחברות.
  // (Next בודק את זה גם בפעולות שרת, ו-SameSite=Lax מונע שליחת העוגייה; זו שכבה שלישית שמכסה גם נתיבי API)
  if (crossSiteWrite(request.method, request.nextUrl.pathname, request.headers)) {
    return new NextResponse("הבקשה נחסמה: היא נשלחה מאתר אחר.", {
      status: 403,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  // הגבלה כללית לדקה לכל כתובת, נגד הצפה בבקשות (בנוסף למגבלות של כניסה, הרשמה ו-AI)
  // בלי כותרת כתובת אמינה (TRUSTED_IP_HEADER) יש גם מגבלה משותפת, כדי שזיוף כתובות לא יעקוף את ההגבלה
  const write = request.method !== "GET" && request.method !== "HEAD";
  const flood = floodCheckRequest(request.headers, write ? "write" : isPrefetch(request.headers) ? "prefetch" : "read");
  if (flood) {
    const page =
      request.headers.get("sec-fetch-dest") === "document" || request.headers.get("accept")?.includes("text/html");
    return new NextResponse(page ? busyPage(flood) : "יותר מדי בקשות. נסו שוב בעוד דקה.", {
      status: 429,
      headers: {
        "Retry-After": String(flood),
        "Content-Type": page ? "text/html; charset=utf-8" : "text/plain; charset=utf-8",
      },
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
      response.cookies.set(SESSION_COOKIE, await signSession(session), sessionCookieOptionsFor(session.role));
    }
    return response;
  }
  const login = new URL("/login", request.url);
  login.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(login);
}

/** דף ידידותי במקום טקסט לבן, שמתרענן לבד כשאפשר להמשיך */
function busyPage(seconds: number): string {
  const wait = Math.min(Math.max(seconds, 1), 60);
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="${wait}">
<title>רגע אחד</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#faf6ef;color:#2b2118;font-family:Heebo,system-ui,sans-serif;padding:16px}
.c{max-width:26rem;background:#fff;border-radius:1.25rem;padding:2rem;text-align:center;box-shadow:0 1px 3px rgba(43,33,24,.12)}
h1{font-size:1.4rem;margin:0 0 .5rem}p{margin:.25rem 0;line-height:1.6}
a{display:inline-block;margin-top:1rem;background:#ff7a59;color:#2a0d05;border-radius:999px;padding:.6rem 1.4rem;text-decoration:none}
</style></head><body><div class="c"><h1>רגע אחד…</h1>
<p>התקבלו הרבה בקשות מהרשת שלכם בדקה האחרונה.</p>
<p>הדף ייטען שוב לבד בעוד ${wait} שניות.</p><a href="">לנסות עכשיו</a></div></body></html>`;
}

export const config = {
  // כל הבקשות חוץ מקבצים סטטיים של האתר
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
