import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { getSession } from "@/lib/auth/current";
import { logout } from "@/lib/auth/actions";
import { HOME_BY_ROLE } from "@/lib/auth/session";
import { CookieBanner } from "@/components/cookies/cookie-banner";
import { SiteFooter } from "@/components/site-footer";
import { SiteChrome } from "@/components/site-chrome";
import { BrandLogo } from "@/components/brand-logo";
import "./globals.css";

export const metadata: Metadata = {
  title: "Supplier Trade",
  description: "השוואת ספקים וסלי רכש לעסקי מזון",
  applicationName: "Supplier Trade",
  appleWebApp: { capable: true, title: "Supplier Trade", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#0d2b2f",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const session = await getSession();
  return (
    <html lang="he" dir="rtl">
      <body className="min-h-screen antialiased">
        <SiteChrome
          footer={<SiteFooter />}
          header={
            <header className="border-b border-border">
              <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
                <Link href={session ? HOME_BY_ROLE[session.role] : "/"}>
                  <BrandLogo />
                </Link>
                {session ? (
                  <div className="flex items-center gap-2 text-sm">
                    <Link
                      href={HOME_BY_ROLE[session.role]}
                      className="flex items-center gap-2 text-muted hover:text-foreground"
                    >
                      <span className="max-sm:hidden">{session.name}</span>
                      <span
                        className="flex size-9 items-center justify-center rounded-full bg-sand font-bold text-foreground"
                        aria-hidden="true"
                      >
                        {session.name.trim().charAt(0)}
                      </span>
                    </Link>
                    <form action={logout}>
                      <button className="rounded-full px-3 py-1.5 text-muted hover:bg-sand hover:text-foreground">
                        יציאה
                      </button>
                    </form>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-sm">
                    <Link href="/login" className="rounded-full px-4 py-2 hover:bg-sand">
                      כניסה
                    </Link>
                    <Link
                      href="/register"
                      className="rounded-full bg-accent px-4 py-2 font-medium text-accent-ink hover:bg-accent-strong"
                    >
                      הרשמה
                    </Link>
                  </div>
                )}
              </nav>
            </header>
          }
        >
          {children}
        </SiteChrome>
        <CookieBanner />
      </body>
    </html>
  );
}
