import { redirect } from "next/navigation";
import { Card } from "@/components/form";
import { getSession } from "@/lib/auth/current";
import { logout } from "@/lib/auth/actions";
import { HOME_BY_ROLE } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { israeliMobile, maskedMobile } from "@/lib/phone/format";
import { phoneVerificationEnabled } from "@/lib/phone/sms";
import { activeDemoCode } from "@/lib/phone/verify";
import { PhoneVerifyForms } from "./forms";

export const dynamic = "force-dynamic";

export default async function VerifyPhonePage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const user = await db.user.findUnique({
    where: { id: session.userId },
    select: { phone: true, phoneVerifiedAt: true },
  });
  if (!user || session.role === "ADMIN" || !phoneVerificationEnabled() || user.phoneVerifiedAt) {
    redirect(HOME_BY_ROLE[session.role]);
  }
  const demo = await activeDemoCode(session.userId);
  const mobile = israeliMobile(user.phone);
  return (
    <div className="mx-auto flex max-w-md flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">אימות מספר הטלפון</h1>
        <p className="text-sm text-muted">
          כדי לשמור על הוגנות בין הספקים, כל חשבון מאמת מספר נייד אחד. שולחים אליו קוד ב-SMS, ומקלידים אותו כאן. זה לוקח
          פחות מדקה.
        </p>
      </div>
      <Card>
        <PhoneVerifyForms
          savedPhone={mobile ? maskedMobile(mobile) : null}
          codeAlreadySent={
            !!demo ||
            !!(await db.phoneCode.findFirst({
              where: { userId: session.userId, usedAt: null, expiresAt: { gt: new Date() } },
              select: { id: true },
            }))
          }
          demoCode={demo?.demoCode ?? null}
        />
      </Card>
      <form action={logout}>
        <button className="text-sm text-muted hover:underline">יציאה מהחשבון</button>
      </form>
    </div>
  );
}
