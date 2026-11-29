import type { Role } from "@prisma/client";
import { requireRole } from "@/lib/auth/current";
import { db } from "@/lib/db";
import { ConfirmButton } from "@/components/confirm-button";
import { decideSuspectCustomer } from "../actions";

const ROLE: Record<Role, string> = { CUSTOMER: "לקוח", SUPPLIER: "ספק", ADMIN: "אדמין" };

export default async function AdminUsers({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; suspect?: string }>;
}) {
  await requireRole("ADMIN");
  const params = await searchParams;
  const q = (params.q ?? "").trim();
  const onlySuspect = params.suspect === "1";
  const contains = { contains: q, mode: "insensitive" as const };
  const suspects = await db.customer.findMany({
    where: { OR: [{ suspectAt: { not: null } }, { blockedAt: { not: null } }] },
    select: {
      id: true,
      businessName: true,
      companyNumber: true,
      suspectReason: true,
      suspectAt: true,
      blockedAt: true,
      users: { select: { email: true, phone: true }, take: 3 },
    },
    orderBy: { suspectAt: "desc" },
    take: 100,
  });
  const users = await db.user.findMany({
    where: onlySuspect
      ? { customer: { OR: [{ suspectAt: { not: null } }, { blockedAt: { not: null } }] } }
      : q
        ? {
            OR: [
              { email: contains },
              { name: contains },
              { customer: { businessName: contains } },
              { supplier: { companyName: contains } },
            ],
          }
        : {},
    include: {
      customer: { select: { businessName: true, companyNumber: true, suspectAt: true, blockedAt: true } },
      supplier: { select: { companyName: true, companyNumber: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">משתמשים</h1>
        <p className="text-sm text-muted">כל מי שנרשם למערכת. מנהל של עסק או ספק מוסיף ומסיר משתמשים בעצמו.</p>
      </div>
      <form className="flex gap-2">
        <input
          name="q"
          defaultValue={q}
          placeholder="חיפוש לפי שם, מייל או עסק"
          aria-label="חיפוש משתמש"
          className="min-w-0 flex-1 rounded-md border border-border bg-surface px-3 py-2 text-base outline-none focus:border-accent"
        />
        <button className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-white">חיפוש</button>
      </form>
      {suspects.length > 0 && (
        <section className="flex flex-col gap-2 rounded-lg border border-accent bg-accent-soft p-4" id="suspects">
          <h2 className="font-bold">עסקים לבדיקה: ייתכן שספק נרשם כעסק ({suspects.length})</h2>
          <p className="text-sm text-muted">
            עסק מסומן כשהטלפון או דומיין המייל שלו שייכים לספק, או כשספק נרשם אחר כך עם אותו ח.פ. הרשמה עם ח.פ. של ספק
            נחסמת מראש.
          </p>
          <ul className="flex flex-col gap-2">
            {suspects.map((c) => (
              <li key={c.id} className="flex flex-col gap-2 rounded-md border border-border bg-surface p-3">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-medium">{c.businessName}</span>
                  {c.companyNumber && <span className="text-xs text-muted">ח.פ. {c.companyNumber}</span>}
                  {c.blockedAt && <span className="rounded-full bg-danger px-2 py-0.5 text-xs text-white">נחסם</span>}
                </div>
                {c.suspectReason && <p className="text-sm">{c.suspectReason}</p>}
                <p className="text-xs text-muted" dir="ltr">
                  {c.users.map((u) => [u.email, u.phone].filter(Boolean).join(" · ")).join(" | ")}
                </p>
                <form action={decideSuspectCustomer} className="flex flex-wrap gap-2">
                  <input type="hidden" name="customerId" value={c.id} />
                  {c.suspectAt && (
                    <button
                      name="decision"
                      value="clear"
                      className="rounded-full border border-border px-3 py-1 text-sm"
                    >
                      זה עסק אמיתי, להסיר סימון
                    </button>
                  )}
                  {c.blockedAt ? (
                    <button
                      name="decision"
                      value="unblock"
                      className="rounded-full border border-border px-3 py-1 text-sm"
                    >
                      ביטול חסימה
                    </button>
                  ) : (
                    <ConfirmButton
                      confirm={`לחסום את ${c.businessName}? המשתמשים שלו ינותקו ולא יוכלו להיכנס לאזור העסק.`}
                      name="decision"
                      value="block"
                      className="rounded-full bg-danger px-3 py-1 text-sm text-white"
                    >
                      חסימת העסק
                    </ConfirmButton>
                  )}
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="rounded-lg border border-border bg-surface p-2">
        {users.length === 0 ? (
          <p className="p-3 text-sm text-muted">לא נמצאו משתמשים.</p>
        ) : (
          <ul className="divide-y divide-border">
            {users.map((u) => (
              <li key={u.id} className="flex flex-col gap-1 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="font-medium">
                    {u.name}
                    {u.isManager && u.role !== "ADMIN" && <span className="text-xs text-muted"> · מנהל</span>}
                    {(u.customer?.suspectAt || u.customer?.blockedAt) && (
                      <span className="text-xs text-danger"> · {u.customer.blockedAt ? "נחסם" : "לבדיקה"}</span>
                    )}
                  </p>
                  <p className="truncate text-xs text-muted" dir="ltr">
                    {u.email}
                    {u.phone && ` · ${u.phone}${u.phoneVerifiedAt ? " ✓" : ""}`}
                  </p>
                </div>
                <p className="shrink-0 text-sm text-muted">
                  {ROLE[u.role]}
                  {(u.customer?.businessName ?? u.supplier?.companyName) &&
                    ` · ${u.customer?.businessName ?? u.supplier?.companyName}`}
                  {(u.customer?.companyNumber ?? u.supplier?.companyNumber) &&
                    ` · ח.פ. ${u.customer?.companyNumber ?? u.supplier?.companyNumber}`}{" "}
                  · {u.createdAt.toLocaleDateString("he-IL")}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
