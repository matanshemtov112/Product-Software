import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/current";
import { customerForUser } from "@/lib/customer/quotes";
import { claimGuestCheck } from "@/lib/guest/claim";

/**
 * המשך הבדיקה של האורח בחשבון העסק: יוצרים ממנה חשבונית ועוברים למסך בדיקת החשבונית,
 * שבו רואים גם את שמות הספקים. בלי חשבון עסק: להרשמה
 */
export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== "CUSTOMER")
    return NextResponse.redirect(new URL("/register?kind=customer", request.url));
  const customer = await customerForUser(session.userId);
  const invoiceId = await claimGuestCheck(customer.id);
  return NextResponse.redirect(new URL(invoiceId ? `/customer/invoices/${invoiceId}` : "/customer", request.url));
}
