import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";
import { clientIp } from "@/lib/audit";
import { clearCookie } from "@/lib/auth/cookie-policy";
import { completeExternalLogin } from "@/lib/auth/external-login";
import { endSupabaseSession, exchangeCode, PKCE_COOKIE, supabaseAuthConfig } from "@/lib/auth/supabase";
import { LIMITS, rateLimit } from "@/lib/rate-limit";

/** חוזרים מ-Google: מאמתים את הקוד מול Supabase (עם סוד ה-PKCE מהעוגייה) ונכנסים לחשבון המתאים */
export async function GET(request: NextRequest) {
  const config = supabaseAuthConfig();
  if (!config?.google) redirect("/login?ext=off");
  const store = await cookies();
  const verifier = store.get(PKCE_COOKIE)?.value;
  clearCookie(store, PKCE_COOKIE, { path: "/auth" });
  const code = request.nextUrl.searchParams.get("code");
  if (!code || !verifier) redirect("/login?ext=failed");

  const ip = (await clientIp()) ?? "unknown";
  const ipKey = `login-ip:${ip}`;
  if (await rateLimit.blocked(ipKey, LIMITS.loginPerIp)) redirect("/login?ext=blocked");

  const identity = await exchangeCode(config, code, verifier);
  if (!identity) {
    await rateLimit.hit(ipKey, LIMITS.loginPerIp);
    redirect("/login?ext=failed");
  }
  await endSupabaseSession(config, identity.accessToken);
  const error = await completeExternalLogin(identity, "google");
  await rateLimit.hit(ipKey, LIMITS.loginPerIp);
  redirect(`/login?ext=${error}`);
}
