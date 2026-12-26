import { NotificationSettings } from "@/components/notifications/settings-page";
import { requireRole } from "@/lib/auth/current";
import { db } from "@/lib/db";
import { saliState } from "@/lib/agent/sali";
import { supplierForUser } from "@/lib/supplier/catalog";

export default async function SupplierNotificationSettings() {
  const session = await requireRole("SUPPLIER");
  const supplier = await supplierForUser(session.userId);
  const [user, sali] = await Promise.all([
    db.user.findUniqueOrThrow({
      where: { id: session.userId },
      select: { email: true },
    }),
    saliState(session.userId, { side: "supplier", orgId: supplier.id }),
  ]);
  return <NotificationSettings userId={session.userId} email={user.email} org="SUPPLIER" sali={sali} />;
}
