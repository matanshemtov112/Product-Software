"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** דפים עם עיצוב מלא משלהם (דף הנחיתה ודפי הכניסה): בלי הכותרת והתחתית הכלליות ובלי מסגרת הרוחב */
function isFullBleed(path: string) {
  return path === "/" || path === "/login" || path.startsWith("/login/") || path === "/try" || path.startsWith("/try/");
}

export function SiteChrome({
  header,
  footer,
  children,
}: {
  header: ReactNode;
  footer: ReactNode;
  children: ReactNode;
}) {
  const fullBleed = isFullBleed(usePathname() ?? "");
  if (fullBleed) return <main>{children}</main>;
  return (
    <>
      {header}
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
      {footer}
    </>
  );
}
