import Link from "next/link";
import { getSession } from "@/lib/auth/current";
import { HOME_BY_ROLE, type Role } from "@/lib/auth/session";
import { EXTERNAL_ERRORS, supabaseAuthConfig } from "@/lib/auth/supabase";
import { LoginForm } from "./login-form";

const SIDE: Record<Role, string> = { CUSTOMER: "עסק", SUPPLIER: "ספק", ADMIN: "מנהל מערכת" };
const AREA_ROLE: [string, Role][] = [
  ["/customer", "CUSTOMER"],
  ["/supplier", "SUPPLIER"],
  ["/admin", "ADMIN"],
];

export const metadata = { title: "כניסה · Supplier Trade" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; out?: string; next?: string; ext?: string }>;
}) {
  const { kind, out, next, ext } = await searchParams;
  const external = supabaseAuthConfig();
  const extError = ext ? EXTERNAL_ERRORS[ext] : undefined;
  // מחוברים כבר, אבל ניסו לפתוח אזור של סוג חשבון אחר: מסבירים במקום להיראות כמו ניתוק
  const session = await getSession();
  const wanted = next ? AREA_ROLE.find(([prefix]) => next.startsWith(prefix))?.[1] : undefined;
  const otherSide = session && wanted && wanted !== session.role ? wanted : null;
  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="text-[30px] leading-[1.25] font-bold lg:text-[36px]">שמחים לראות אתכם שוב</h1>
        <p className="leading-[1.55] text-muted">נכנסים, ובודקים אם הספקים שלכם עדיין הכי משתלמים.</p>
      </div>
      {out === "all" && (
        <p role="status" className="rounded-md border border-border bg-surface px-3 py-2 text-sm">
          יצאתם מהחשבון בכל המכשירים.
        </p>
      )}
      {out === "deletion" && (
        <p role="status" className="rounded-md border border-border bg-surface px-3 py-2 text-sm">
          קיבלנו את הבקשה למחוק את החשבון, והוא יימחק סופית בעוד 30 יום. התחרטתם? פשוט היכנסו שוב ובטלו את המחיקה.
        </p>
      )}
      {session && (
        <div role="status" className="flex flex-col gap-2 rounded-md border border-border bg-surface px-3 py-2 text-sm">
          <p>
            אתם כבר מחוברים כ-{session.name} ({SIDE[session.role]}).
            {otherSide &&
              ` הדף שפתחתם שייך לחשבון ${SIDE[otherSide]}. כדי להיכנס אליו, התחברו כאן עם חשבון ה${SIDE[otherSide]}.`}
          </p>
          <Link href={HOME_BY_ROLE[session.role]} className="font-medium text-accent-text">
            חזרה לחשבון שלי
          </Link>
        </div>
      )}
      {extError && (
        <p role="alert" className="rounded-md border border-border bg-surface px-3 py-2 text-sm">
          {extError}
        </p>
      )}
      {external && (
        <div className="flex flex-col gap-2">
          {external.google && (
            // קישור רגיל (לא טופס): המעבר ל-Google נעשה בהפניה מהשרת
            <a
              href="/auth/google"
              className="rounded-full border border-border bg-surface px-4 py-2 text-center font-medium hover:bg-sand"
            >
              כניסה עם Google
            </a>
          )}
          {external.phone && (
            <Link
              href="/login/phone"
              className="rounded-full border border-border bg-surface px-4 py-2 text-center font-medium hover:bg-sand"
            >
              כניסה עם קוד SMS לנייד
            </Link>
          )}
          <p className="text-center text-xs text-muted">או עם אימייל וסיסמה</p>
        </div>
      )}
      <LoginForm initialKind={kind === "supplier" || otherSide === "SUPPLIER" ? "supplier" : "customer"} />
    </>
  );
}
