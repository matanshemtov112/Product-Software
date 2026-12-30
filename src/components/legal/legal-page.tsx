import Link from "next/link";
import { LegalText } from "@/components/legal/legal-text";
import { companyDetails, fillDetails } from "@/lib/legal/company";

/** עמוד מסמך משפטי: כותרת, גרסה, הנוסח, וקישורים למסמכים האחרים. עובד בלי להתחבר */
export function LegalPage({
  title,
  version,
  intro,
  text,
}: {
  title: string;
  version?: string;
  intro?: string;
  text: string;
}) {
  return (
    <article className="mx-auto flex max-w-3xl flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold">{title}</h1>
        {version && <p className="text-sm text-muted">גרסה: {version}</p>}
        {intro && <p className="text-sm text-muted">{intro}</p>}
      </header>
      <div className="rounded-lg border border-border bg-surface p-5 text-[13px] sm:p-7">
        <LegalText text={fillDetails(text, companyDetails())} />
      </div>
      <nav aria-label="מסמכים נוספים" className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <Link href="/terms" className="text-accent-text hover:underline">
          תנאי שימוש לעסקים
        </Link>
        <Link href="/terms/suppliers" className="text-accent-text hover:underline">
          הסכם ספקים
        </Link>
        <Link href="/privacy" className="text-accent-text hover:underline">
          מדיניות פרטיות
        </Link>
        <Link href="/accessibility" className="text-accent-text hover:underline">
          הצהרת נגישות
        </Link>
        <Link href="/cookies" className="text-accent-text hover:underline">
          עוגיות
        </Link>
      </nav>
    </article>
  );
}
