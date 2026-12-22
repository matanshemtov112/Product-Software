import type { Metadata } from "next";
import Link from "next/link";
import { BotFields } from "@/components/bot-fields";
import { Field, Input, Select } from "@/components/form";
import { NightFooter, NightHeader, NightPage, nightContainer, pill } from "@/components/landing/night-shell";
import { InvoiceUpload } from "@/app/customer/invoices/new/invoice-upload";
import { getSession } from "@/lib/auth/current";
import { HOME_BY_ROLE } from "@/lib/auth/session";
import { formStamp, turnstileSiteKey } from "@/lib/bot/guard";
import { db } from "@/lib/db";
import { settingOn } from "@/lib/site-settings";
import { guestCheck } from "./actions";

export const metadata: Metadata = {
  title: "בדיקת חשבונית בלי הרשמה · Supplier Trade",
  description: "צלמו חשבונית של ספק ותראו כמה הייתם חוסכים אצל ספקים אחרים באזור.",
};

export default async function TryPage() {
  const session = await getSession();
  const home = session ? HOME_BY_ROLE[session.role] : null;
  const on = await settingOn("guestInvoiceCheck");
  const regions = on ? await db.region.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }) : [];
  return (
    <NightPage>
      <NightHeader home={home} nav={false} />
      <main className={`${nightContainer} flex max-w-3xl! flex-col gap-5 pt-4 pb-16`}>
        <div className="flex flex-col gap-2">
          <h1 className="text-[34px] leading-[1.15] font-bold sm:text-[44px]">
            כמה הייתם חוסכים <span className="text-[#ffb199]">על החשבונית הזו?</span>
          </h1>
          <p className="text-lg text-muted">
            צלמו חשבונית או תעודת משלוח של ספק שאתם עובדים איתו. נשווה כל שורה למחירים של הספקים שמגיעים אליכם, ונראה כמה
            אפשר לחסוך בחודש. בלי הרשמה, בלי פרטים אישיים.
          </p>
        </div>
        {!on ? (
          <div className="flex flex-col gap-3 rounded-[22px] border border-border bg-surface p-5">
            <p>הבדיקה בלי הרשמה סגורה כרגע. בחשבון חינמי אפשר להעלות חשבוניות ולראות את כל ההשוואה.</p>
            <Link
              href="/register?kind=customer"
              className={`${pill} h-12 w-fit bg-accent px-6 text-accent-ink hover:bg-accent-strong`}
            >
              הרשמה בחינם
            </Link>
          </div>
        ) : (
          <InvoiceUpload action={guestCheck} submitLabel="בדיקה כמה אפשר לחסוך">
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="עיר העסק">
                <Input name="city" autoComplete="address-level2" required placeholder="למשל חיפה" />
              </Field>
              <Field label="אזור">
                <Select name="regionId" required defaultValue="">
                  <option value="" disabled>
                    בחירת אזור
                  </option>
                  {regions.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="כמה חשבוניות כאלה בחודש?">
                <Select name="invoicesPerMonth" defaultValue="4">
                  <option value="1">פעם בחודש</option>
                  <option value="2">פעמיים בחודש</option>
                  <option value="4">כל שבוע</option>
                  <option value="8">פעמיים בשבוע</option>
                  <option value="13">3 פעמים בשבוע</option>
                  <option value="26">כל יום</option>
                </Select>
              </Field>
            </div>
            <BotFields stamp={formStamp()} siteKey={turnstileSiteKey()} />
          </InvoiceUpload>
        )}
        <ul className="flex flex-col gap-1.5 text-sm text-muted">
          <li>✓ אחרי הרשמה חינם (בלי כרטיס אשראי) משאירים פנייה לספק שבחרתם, ושם הספק נחשף לכם. הבדיקה ממשיכה איתכם לחשבון.</li>
          <li>✓ את התמונה עצמה אנחנו לא שומרים. רק את השורות שנקראו, ל-24 שעות.</li>
          <li>
            ✓ החשבונית נקראת אוטומטית בעזרת Claude של Anthropic.{" "}
            <Link href="/privacy" className="underline hover:text-foreground">
              פרטיות
            </Link>
          </li>
        </ul>
      </main>
      <NightFooter />
    </NightPage>
  );
}
