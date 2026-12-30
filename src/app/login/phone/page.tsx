import Link from "next/link";
import { redirect } from "next/navigation";
import { Card } from "@/components/form";
import { supabaseAuthConfig } from "@/lib/auth/supabase";
import { PhoneLoginForm } from "./phone-login-form";

export const metadata = { title: "כניסה עם קוד SMS" };

export default function PhoneLoginPage() {
  if (!supabaseAuthConfig()?.phone) redirect("/login?ext=off");
  return (
    <div className="mx-auto flex max-w-sm flex-col gap-4">
      <h1 className="text-2xl font-bold">כניסה עם קוד SMS</h1>
      <p className="text-sm text-muted">
        נשלח קוד לנייד שאימתתם בחשבון שלכם. אם עוד לא אימתתם נייד, היכנסו עם אימייל וסיסמה ואמתו אותו בחשבון.
      </p>
      <Card>
        <PhoneLoginForm />
      </Card>
      <Link href="/login" className="text-sm text-accent-text">
        חזרה לכניסה עם אימייל
      </Link>
    </div>
  );
}
