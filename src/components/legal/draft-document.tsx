import Link from "next/link";
import { Card } from "@/components/form";

/**
 * מסמך משפטי שעדיין לא נכתב: רק מבנה הפרקים, עם מקום לנוסח של עורך הדין.
 * כל פסקה עם [להשלמה ע״י עו״ד] היא מקום שמור, לא נוסח מחייב.
 */
export function DraftDocument({
  title,
  version,
  intro,
  sections,
}: {
  title: string;
  version: string;
  intro: string;
  sections: { heading: string; covers: string }[];
}) {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="text-sm text-muted">גרסה: {version}</p>
      </div>
      <p role="note" className="rounded-md border border-accent bg-accent-soft px-4 py-3 text-sm">
        טיוטה: הנוסח המלא ייכתב ויאושר על ידי עורך דין לפני פתיחת השירות ללקוחות. כל פרק כאן מתאר רק מה הוא יכלול.
      </p>
      <Card>
        <p className="text-sm">{intro}</p>
      </Card>
      {sections.map((s, i) => (
        <Card key={s.heading}>
          <h2 className="mb-1 font-semibold">
            {i + 1}. {s.heading}
          </h2>
          <p className="text-sm text-muted">יכלול: {s.covers}</p>
          <p className="mt-2 text-sm">[להשלמה ע״י עו״ד]</p>
        </Card>
      ))}
      <Link href="/" className="text-sm text-accent-text hover:underline">
        חזרה לדף הבית
      </Link>
    </div>
  );
}
