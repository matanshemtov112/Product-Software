"use client";

import Link from "next/link";
import { usePendingNav } from "@/components/use-pending-nav";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BellLink } from "@/components/notifications/bell-link";
import { Needs } from "@/components/needs";
import { Sali } from "@/components/agent/sali";

/** כמה זמן עבר מהבדיקה האחרונה, בניסוח קצר */
function since(days: number | null) {
  if (days === null) return "לא נבדק";
  if (days < 1) return "נבדק היום";
  if (days < 30) return `נבדק לפני ${days} ימים`;
  return "הגיע הזמן לבדוק";
}

/** קטגוריה בתפריט: כותרת ומתחתיה הדפים שלה */
function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-t border-border pt-3">
      <p className="px-3 pb-1.5 text-sm font-semibold">{title}</p>
      <ul className="flex flex-col gap-0.5">{children}</ul>
    </div>
  );
}

export function CustomerSidebar({
  businessName,
  cuisine,
  saved,
  replies,
  unread,
  agreements,
}: {
  /** עסקאות עם מחיר מובטח בתוקף */
  agreements: number;
  businessName: string;
  cuisine: string;
  /** ימים מאז הבדיקה האחרונה, מחושב בשרת כדי שהטקסט יהיה זהה בשרת ובדפדפן */
  saved: { id: string; name: string; checkedDaysAgo: number | null }[];
  replies: number;
  unread: number;
}) {
  const pathname = usePathname();
  const pendingNav = usePendingNav(pathname);
  // בטלפון התפריט מקופל, כדי שהתוכן של הדף יופיע מיד; נסגר אחרי מעבר לדף אחר
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  const item = (selected: boolean) =>
    `flex items-center justify-between gap-2 rounded-2xl px-3 py-2 text-sm ${selected ? "bg-ink font-medium text-highlight [&_.text-muted]:text-ink-muted" : "hover:bg-sand"}`;

  return (
    <nav
      ref={pendingNav.ref}
      onClickCapture={pendingNav.onClickCapture}
      aria-label="תפריט מסעדה"
      className="flex flex-col gap-4"
    >
      <div className="flex items-center justify-between gap-2 px-3 pt-2 max-md:pb-2">
        <div className="min-w-0">
          <p className="truncate font-semibold">{businessName}</p>
          <p className="text-xs text-muted">{cuisine}</p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="customer-menu"
          className="flex shrink-0 items-center gap-2 rounded-md border border-border px-3 py-1.5 text-sm md:hidden"
        >
          {open ? "סגירת התפריט" : "תפריט"}
          {!open && unread > 0 && (
            <span className="rounded-full bg-accent px-1.5 text-xs text-accent-ink">
              {unread}
            </span>
          )}
        </button>
      </div>
      <div
        id="customer-menu"
        className={`${open ? "flex" : "hidden"} flex-col gap-4 md:flex`}
      >
        <BellLink href="/customer/notifications" unread={unread} />
        <Link
          href="/customer/assistant"
          className={`mx-1 -mt-2 rounded-md border px-3 py-2 text-center text-sm font-medium ${pathname === "/customer/assistant" ? "border-accent bg-accent-soft text-accent" : "border-border hover:border-accent hover:text-accent"}`}
        >
          <span className="inline-flex items-center justify-center gap-1.5">
            <Sali size={24} />
            העוזר החכם
          </span>
        </Link>
        <Needs p="buy">
          <Link
            href="/customer/baskets/new"
            className="mx-1 rounded-full bg-accent px-3 py-2 text-center text-sm font-medium text-accent-ink"
          >
            + בדיקת מחירים חדשה
          </Link>
          <Link
            href="/customer/invoices/new"
            className={`mx-1 -mt-2 rounded-full border px-3 py-2 text-center text-sm font-medium ${pathname.startsWith("/customer/invoices") ? "border-accent bg-accent-soft text-accent-text" : "border-accent text-accent-text hover:bg-accent-soft"}`}
          >
            העלאת חשבונית
          </Link>
        </Needs>
        <div>
          <p className="px-3 pb-1 text-xs font-medium text-muted">
            הסלים השמורים שלי
          </p>
          {saved.length === 0 ? (
            <p className="px-3 text-xs text-muted">
              אחרי בדיקה אפשר לשמור את הסל ולבדוק אותו שוב כל חודש.
            </p>
          ) : (
            <ul className="flex flex-col gap-0.5">
              {saved.map((b) => {
                const stale = since(b.checkedDaysAgo) === "הגיע הזמן לבדוק";
                return (
                  <li key={b.id}>
                    <Link
                      href={`/customer/baskets/${b.id}`}
                      className={item(
                        pathname.startsWith(`/customer/baskets/${b.id}`),
                      )}
                    >
                      <span className="min-w-0">
                        <span className="block truncate">{b.name}</span>
                        <span
                          className={`block text-xs ${stale ? "text-accent-text" : "text-muted"}`}
                        >
                          {since(b.checkedDaysAgo)}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <Group title="ספקים ומחירים">
          <li>
            <Link href="/customer/suppliers" className={item(pathname.startsWith("/customer/suppliers"))}>
              הספקים שלי
            </Link>
          </li>
          <li>
            <Link href="/customer/deals" className={item(pathname.startsWith("/customer/deals"))}>
              מבצעים
            </Link>
          </li>
          <li>
            <Link href="/customer/competitors" className={item(pathname === "/customer/competitors")}>
              השוואה לספק שלי
            </Link>
          </li>
          {/* data-needs על ה-li עצמו: עטיפה ב-div בתוך רשימה פוגעת בקוראי מסך */}
          <li data-needs="buy">
            <Link href="/customer/photo-search" className={item(pathname === "/customer/photo-search")}>
              חיפוש לפי צילום
            </Link>
          </li>
        </Group>
        <Group title="הפעילות שלי">
          <li>
            <Link href="/customer" className={item(pathname === "/customer")}>
              סקירה ובדיקות
            </Link>
          </li>
          <li>
            <Link href="/customer/reports" className={item(pathname.startsWith("/customer/reports"))}>
              דוח חודשי
            </Link>
          </li>
          <li>
            <Link
              href="/customer/inquiries"
              className={item(pathname === "/customer/inquiries" || pathname.startsWith("/customer/matches"))}
            >
              <span>פניות לספקים</span>
              {replies > 0 && <span className="text-xs text-muted">{replies} תשובות</span>}
            </Link>
          </li>
          <li>
            <Link href="/customer/agreements" className={item(pathname.startsWith("/customer/agreements"))}>
              <span>מחירים מובטחים</span>
              {agreements > 0 && <span className="text-xs text-muted">{agreements} בתוקף</span>}
            </Link>
          </li>
          <li>
            <Link href="/customer/history" className={item(pathname === "/customer/history")}>
              היסטוריה
            </Link>
          </li>
        </Group>
        <Group title="הגדרות">
          <li>
            <Link href="/customer/profile" className={item(pathname === "/customer/profile")}>
              פרטי העסק
            </Link>
          </li>
          <li>
            <Link href="/account/security" className={item(pathname === "/account/security")}>
              אבטחת החשבון
            </Link>
          </li>
          <li>
            <Link href="/account/privacy" className={item(pathname === "/account/privacy")}>
              המידע שלי
            </Link>
          </li>
          <li>
            <Link
              href="/customer/notifications/settings"
              className={item(pathname === "/customer/notifications/settings")}
            >
              התראות וסלי
            </Link>
          </li>
          <li>
            <Link href="/customer/team" className={item(pathname === "/customer/team")}>
              משתמשים
            </Link>
          </li>
        </Group>
      </div>
    </nav>
  );
}
