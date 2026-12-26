import Link from "next/link";

/** תחתית האתר: פרטיות, מדיניות עוגיות והגדרות עוגיות זמינים מכל דף */
export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <nav
        aria-label="מידע משפטי"
        className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-5 text-sm text-muted"
      >
        <Link href="/terms" className="hover:text-foreground hover:underline">
          תנאי שימוש
        </Link>
        <Link href="/terms/suppliers" className="hover:text-foreground hover:underline">
          הסכם ספקים
        </Link>
        <Link href="/privacy" className="hover:text-foreground hover:underline">
          פרטיות
        </Link>
        <Link href="/accessibility" className="hover:text-foreground hover:underline">
          הצהרת נגישות
        </Link>
        <Link href="/cookies" className="hover:text-foreground hover:underline">
          מדיניות עוגיות
        </Link>
        <Link href="/cookies#settings" className="hover:text-foreground hover:underline">
          הגדרות עוגיות
        </Link>
      </nav>
    </footer>
  );
}
