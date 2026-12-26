"use client";

import { Sali } from "@/components/agent/sali";
import Link from "next/link";
import { usePendingNav } from "@/components/use-pending-nav";
import { BellLink } from "@/components/notifications/bell-link";
import { usePathname, useSearchParams } from "next/navigation";

export function SupplierSidebar({
  categories,
  total,
  newInquiries,
  rating,
  billing,
  unread,
  agreements,
}: {
  /** עסקאות עם מחיר מובטח בתוקף */
  agreements: number;
  categories: { id: string; name: string; count: number }[];
  total: number;
  newInquiries: number;
  /** undefined: הביקורות הישנות כבויות והקישור לא מוצג */
  rating?: { average: number; count: number } | null;
  /** החיוב לפי פנייה פעיל: מציגים את "חיוב ותשלום" */
  billing?: boolean;
  unread: number;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const pendingNav = usePendingNav(`${pathname}?${params.toString()}`);
  const onProducts = pathname === "/supplier";
  const active = params.get("category");
  const view = params.get("view");

  const href = (category?: string) => {
    const next = new URLSearchParams();
    if (category) next.set("category", category);
    if (view) next.set("view", view);
    const qs = next.toString();
    return qs ? `/supplier?${qs}` : "/supplier";
  };
  const item = (selected: boolean) =>
    `flex items-center justify-between rounded-2xl px-3 py-2 text-sm ${selected ? "bg-ink font-medium text-highlight [&_.text-muted]:text-ink-muted" : "hover:bg-sand"}`;

  return (
    <nav ref={pendingNav.ref} onClickCapture={pendingNav.onClickCapture} aria-label="תפריט ספק" className="flex flex-col gap-4">
      <BellLink href="/supplier/notifications" unread={unread} />
      <Link href="/supplier/assistant" className={item(pathname === "/supplier/assistant")}>
        <span>עוזר AI</span>
        <Sali size={24} />
      </Link>
      <div>
        <p className="px-3 pb-1 text-xs font-medium text-muted">המוצרים שלי</p>
        <ul className="flex flex-col gap-0.5">
          <li>
            <Link href={href()} className={item(onProducts && !active)}>
              <span>כל המוצרים</span>
              <span className="text-xs text-muted">{total}</span>
            </Link>
          </li>
          {categories.map((c) => (
            <li key={c.id}>
              <Link href={href(c.id)} className={item(onProducts && active === c.id)}>
                <span>{c.name}</span>
                <span className="text-xs text-muted">{c.count}</span>
              </Link>
            </li>
          ))}
          <li>
            <Link href="/supplier/deals" className={item(pathname === "/supplier/deals")}>
              מבצעים
            </Link>
          </li>
        </ul>
      </div>
      <div>
        <p className="px-3 pb-1 text-xs font-medium text-muted">לקוחות</p>
        <ul className="flex flex-col gap-0.5">
          <li>
            <Link href="/supplier/market" className={item(pathname === "/supplier/market")}>
              מיקום מול השוק
            </Link>
          </li>
          <li>
            <Link href="/supplier/demand" className={item(pathname === "/supplier/demand")}>
              ביקוש באזור
            </Link>
          </li>
          <li>
            <Link
              href="/supplier/inquiries"
              className={item(pathname.startsWith("/supplier/inquiries") || pathname.startsWith("/supplier/matches"))}
            >
              <span>פניות</span>
              {newInquiries > 0 && (
                <span
                  className="rounded-full bg-accent px-2 text-xs font-medium text-accent-ink"
                  aria-label={`${newInquiries} חדשות`}
                >
                  {newInquiries}
                </span>
              )}
            </Link>
          </li>
          <li>
            <Link href="/supplier/leads" className={item(pathname === "/supplier/leads")}>
              הפניות שלי והחיובים
            </Link>
          </li>
          <li>
            <Link href="/supplier/agreements" className={item(pathname.startsWith("/supplier/agreements"))}>
              <span>עסקאות</span>
              {agreements > 0 && <span className="text-xs text-muted">{agreements} בתוקף</span>}
            </Link>
          </li>
          {rating !== undefined && (
            <li>
              <Link href="/supplier/reviews" className={item(pathname === "/supplier/reviews")}>
                <span>דירוגים</span>
                {rating && (
                  <span className="text-xs text-muted" aria-label={`ממוצע ${rating.average.toFixed(1)}`}>
                    ★ {rating.average.toFixed(1)}
                  </span>
                )}
              </Link>
            </li>
          )}
        </ul>
      </div>
      <div>
        <p className="px-3 pb-1 text-xs font-medium text-muted">החשבון שלי</p>
        <ul className="flex flex-col gap-0.5">
          <li>
            <Link href="/supplier/profile" className={item(pathname === "/supplier/profile")}>
              פרטי פרופיל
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
            <Link href="/supplier/verification" className={item(pathname === "/supplier/verification")}>
              אימות החשבון
            </Link>
          </li>
          {billing && (
            <li data-needs="manage">
              <Link href="/supplier/billing" className={item(pathname === "/supplier/billing")}>
                חיוב ותשלום
              </Link>
            </li>
          )}
          <li>
            <Link
              href="/supplier/notifications/settings"
              className={item(pathname === "/supplier/notifications/settings")}
            >
              התראות וסלי
            </Link>
          </li>
          <li>
            <Link href="/supplier/team" className={item(pathname === "/supplier/team")}>
              משתמשים
            </Link>
          </li>
          <li>
            <Link href="/supplier/buying" className={item(pathname === "/supplier/buying")}>
              קנייה מספקים
            </Link>
          </li>
        </ul>
      </div>
    </nav>
  );
}
