import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { NightFooter, NightHeader, NightPage, nightContainer, pill } from "@/components/landing/night-shell";
import { getSession } from "@/lib/auth/current";
import { HOME_BY_ROLE } from "@/lib/auth/session";
import { shekels } from "@/lib/format";
import type { GuestSummary } from "@/lib/guest-check";
import { pendingGuestCheck } from "@/lib/guest/claim";

export const metadata: Metadata = { title: "כמה הייתם חוסכים · Supplier Trade" };

/** התוצאה של בדיקת האורח: סכום החיסכון ומחיר לכל מוצר, בלי שמות הספקים */
export default async function TryResultPage() {
  const check = await pendingGuestCheck();
  if (!check) redirect("/try");
  const session = await getSession();
  const home = session ? HOME_BY_ROLE[session.role] : null;
  const s = check.summary as unknown as GuestSummary;
  const unmatched = s.totalLines - s.matched;
  const signup = session?.role === "CUSTOMER" ? "/try/claim" : "/register?kind=customer";

  return (
    <NightPage>
      <NightHeader home={home} nav={false} />
      <main className={`${nightContainer} flex max-w-4xl! flex-col gap-5 pt-4 pb-16`}>
        {s.rows.length === 0 ? (
          <div className="flex flex-col gap-3 rounded-[22px] border border-border bg-surface p-6">
            <h1 className="text-3xl font-bold">לא מצאנו עדיין ספקים למוצרים האלה באזור שלכם</h1>
            <p className="text-muted">
              קראנו {s.totalLines} שורות, ו-{s.matched} מהן תאמו למוצרים במערכת. אנחנו מצרפים ספקים חדשים כל הזמן. אחרי
              הרשמה חינם נודיע לכם כשיופיע ספק זול יותר.
            </p>
            <Link href={signup} className={`${pill} h-12 w-fit bg-accent px-6 text-accent-ink hover:bg-accent-strong`}>
              הרשמה בחינם
            </Link>
          </div>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-[1.2fr_1fr]">
              <div className="rounded-[22px] border-[1.5px] border-[#2b5a60] bg-surface p-6">
                <p className="text-sm text-muted">
                  {s.monthlySavingAgorot > 0 ? "אפשר לחסוך בחודש על המוצרים האלה" : "החיסכון האפשרי בחודש"}
                </p>
                <p className="text-[52px] leading-[1.1] font-bold text-[#ffb199] tabular-nums">
                  {shekels(s.monthlySavingAgorot)}
                </p>
                <p className="text-sm text-muted">
                  {s.monthlySavingAgorot > 0
                    ? `${shekels(s.monthlySavingAgorot * 12)} בשנה. היום: ${shekels(s.currentMonthlyAgorot)} בחודש, הכי זול: ${shekels(s.bestMonthlyAgorot)}, כולל מינימום הזמנה.`
                    : "המחירים שאתם משלמים טובים ביחס לספקים באזור. כדאי לבדוק שוב כשמחירים משתנים."}
                </p>
              </div>
              <div className="flex flex-col justify-between gap-4 rounded-[22px] border-[1.5px] border-[#5b8a24] bg-[#3f6212] p-6 text-[#f4efe6]">
                <div>
                  <p className="text-xl font-bold">אצל אילו ספקים?</p>
                  <p className="mt-1 text-sm">
                    {s.suppliersInPlan === 1
                      ? "ספק אחד באזור שלכם נותן את המחיר הזה."
                      : `שילוב של ${s.suppliersInPlan} ספקים באזור שלכם נותן את המחיר הזה.`}{" "}
                    אחרי הרשמה חינם, בלי כרטיס אשראי, רואים את תנאי האספקה ומשאירים פנייה לספק שבחרתם, והוא חוזר אליכם. הבדיקה הזו עוברת איתכם לחשבון.
                  </p>
                </div>
                <Link
                  href={signup}
                  className={`${pill} h-12 bg-[#f4efe6] px-6 text-[#2a4209] hover:bg-white`}
                >
                  {session?.role === "CUSTOMER" ? "להמשיך בחשבון שלי ←" : "הרשמה חינם ופנייה לספקים ←"}
                </Link>
              </div>
            </div>

            <section className="overflow-hidden rounded-[22px] border border-border bg-surface">
              <h2 className="px-5 pt-4 pb-2 text-lg font-semibold">מוצר מול מוצר</h2>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-sm">
                  <thead className="text-muted">
                    <tr className="border-b border-border">
                      <th className="px-5 py-2 text-start font-normal">מוצר</th>
                      <th className="px-3 py-2 text-start font-normal">כמות בחודש</th>
                      <th className="px-3 py-2 text-start font-normal">אתם משלמים</th>
                      <th className="px-3 py-2 text-start font-normal">הכי זול שמצאנו</th>
                      <th className="px-5 py-2 text-start font-normal">חיסכון בחודש</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.rows.map((r) => (
                      <tr key={r.productName} className="border-b border-border/60 last:border-0">
                        <td className="px-5 py-2.5 font-medium">{r.productName}</td>
                        <td className="px-3 py-2.5 tabular-nums">
                          {r.monthlyQuantity.toLocaleString("he-IL", { maximumFractionDigits: 1 })} {r.unit}
                        </td>
                        <td className="px-3 py-2.5 tabular-nums">{shekels(r.paidUnitAgorot, 2)}</td>
                        <td className="px-3 py-2.5 tabular-nums">{shekels(r.bestUnitAgorot, 2)}</td>
                        <td
                          className={`px-5 py-2.5 font-bold tabular-nums ${r.monthlySavingAgorot > 0 ? "text-[#c7e08f]" : "text-muted"}`}
                        >
                          {r.monthlySavingAgorot > 0 ? shekels(r.monthlySavingAgorot) : "המחיר שלכם טוב"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <p className="text-xs text-muted">
              מחירים ללא מע״מ, ליחידה (ק״ג, ליטר או יחידה). המחיר הזול כולל מבצעים בתוקף ומינימום הזמנה של הספק.
              {unmatched > 0 && ` ${unmatched} שורות מהחשבונית לא תאמו למוצר במערכת ולא נכללו. אחרי הרשמה אפשר להתאים אותן ידנית.`}
            </p>
          </>
        )}
        <Link href="/try" className="w-fit text-sm text-muted underline hover:text-foreground">
          בדיקה של חשבונית אחרת
        </Link>
      </main>
      <NightFooter />
    </NightPage>
  );
}
