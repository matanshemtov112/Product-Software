import { NextResponse } from "next/server";
import { cookieOptions } from "@/lib/auth/cookie-policy";
import { googleAuthorizeUrl, pkcePair, PKCE_COOKIE, PKCE_MINUTES, supabaseAuthConfig } from "@/lib/auth/supabase";

const appUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");

/** כפתור "כניסה עם Google": שומר סוד PKCE בעוגייה ושולח ל-Google דרך Supabase */
export async function GET() {
  const config = supabaseAuthConfig();
  if (!config?.google) return NextResponse.redirect(`${appUrl()}/login?ext=off`);
  const { verifier, challenge } = pkcePair();
  const response = NextResponse.redirect(googleAuthorizeUrl(config, `${appUrl()}/auth/callback`, challenge));
  // SameSite=Lax (ולא Strict): החזרה מ-Google היא מעבר מאתר אחר, ובלי העוגייה אי אפשר להשלים את הכניסה
  response.cookies.set(PKCE_COOKIE, verifier, cookieOptions(PKCE_MINUTES * 60, { path: "/auth" }));
  return response;
}
