import Link from "next/link";
import { Card } from "@/components/form";
import { ForgotForm } from "./forgot-form";
import { formStamp, turnstileSiteKey } from "@/lib/bot/guard";

export const dynamic = "force-dynamic";

export const metadata = { title: "שכחתי סיסמה" };

export default function ForgotPasswordPage() {
  return (
    <div className="mx-auto flex max-w-sm flex-col gap-4">
      <h1 className="text-2xl font-bold">שכחתי סיסמה</h1>
      <Card>
        <ForgotForm stamp={formStamp()} siteKey={turnstileSiteKey()} />
      </Card>
      <Link href="/login" className="text-sm text-accent-text">
        חזרה לכניסה
      </Link>
    </div>
  );
}
