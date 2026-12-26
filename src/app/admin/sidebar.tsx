"use client";

import Link from "next/link";
import { usePendingNav } from "@/components/use-pending-nav";
import { usePathname } from "next/navigation";

interface Pending {
  suppliers: number;
  prices: number;
  products: number;
  feedback: number;
  reports: number;
  violations: number;
  documents: number;
  /** ערעורים פתוחים של ספקים על פניות */
  leadDisputes: number;
}

const ITEMS: { href: string; label: string; pending?: keyof Pending }[] = [
  { href: "/admin", label: "סקירה ודוחות" },
  { href: "/admin/suppliers", label: "ספקים", pending: "suppliers" },
  { href: "/admin/customers", label: "מסעדות" },
  { href: "/admin/prices", label: "אישור מחירים ומותגים", pending: "prices" },
  {
    href: "/admin/products",
    label: "מוצרים ושמות נרדפים",
    pending: "products",
  },
  { href: "/admin/categories", label: "קטגוריות" },
  { href: "/admin/leads", label: "פניות וחיובים", pending: "leadDisputes" },
  { href: "/admin/billing", label: "חיובי ספקים" },
  { href: "/admin/feedback", label: "משוב מלקוחות", pending: "feedback" },
  { href: "/admin/verification", label: "אימות ספקים", pending: "documents" },
  { href: "/admin/violations", label: "הפרות מחיר", pending: "violations" },
  { href: "/admin/reports", label: "דיווחים", pending: "reports" },
  { href: "/admin/holds", label: "מסגרות אשראי" },
  { href: "/admin/users", label: "משתמשים" },
  { href: "/admin/emails", label: "אימיילים שנשלחו" },
  { href: "/admin/audit", label: "יומן פעולות" },
  { href: "/admin/landing-images", label: "תמונות למסך הכניסה" },
  { href: "/admin/settings", label: "הגדרות האתר" },
  { href: "/account/security", label: "אבטחת החשבון" },
];

export function AdminSidebar({ pending }: { pending: Pending }) {
  const pathname = usePathname();
  const pendingNav = usePendingNav(pathname);
  return (
    <nav ref={pendingNav.ref} onClickCapture={pendingNav.onClickCapture} aria-label="ניהול" className="flex flex-col gap-1">
      <p className="px-3 pt-2 pb-1 font-semibold">ניהול הפלטפורמה</p>
      <ul className="flex flex-col gap-0.5">
        {ITEMS.map((i) => {
          const active = i.href === "/admin" ? pathname === "/admin" : pathname.startsWith(i.href);
          const count = i.pending ? pending[i.pending] : 0;
          return (
            <li key={i.href}>
              <Link
                href={i.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center justify-between rounded-2xl px-3 py-2 text-sm ${
                  active ? "bg-ink font-medium text-highlight [&_.text-muted]:text-ink-muted" : "hover:bg-sand"
                }`}
              >
                <span>{i.label}</span>
                {count > 0 && (
                  <span
                    className="rounded-full bg-accent px-2 text-xs font-medium text-accent-ink"
                    aria-label={`${count} ממתינים`}
                  >
                    {count}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
