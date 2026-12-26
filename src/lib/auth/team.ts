import { db } from "@/lib/db";
import { getSession } from "./current";
import { teamRoleOf } from "./permission-check";

/** הארגון של המשתמש המחובר (עסק או ספק) וכל מה שצריך לניהול הצוות */
export async function currentMember() {
  const session = await getSession();
  if (!session || (session.role !== "CUSTOMER" && session.role !== "SUPPLIER")) return null;
  const user = await db.user.findUnique({ where: { id: session.userId } });
  if (!user) return null;
  // לפי הצד שהמשתמש נמצא בו: לספק עם חשבון קנייה יש גם עסק וגם ספק
  const org =
    session.role === "CUSTOMER" && user.customerId
      ? { customerId: user.customerId }
      : session.role === "SUPPLIER" && user.supplierId
        ? { supplierId: user.supplierId }
        : null;
  if (!org) return null;
  return { user, org, role: session.role };
}

export async function teamMembers(org: { customerId: string } | { supplierId: string }) {
  return db.user.findMany({
    where: { ...org, deletedAt: null },
    select: { id: true, name: true, email: true, phone: true, isManager: true, teamRole: true, createdAt: true },
    orderBy: [{ isManager: "desc" }, { createdAt: "asc" }],
  });
}

/** האם המשתמש המחובר הוא מנהל העסק או הספק */
export async function isManager(userId: string) {
  return (await teamRoleOf(userId)) === "MANAGER";
}
