import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { db } from "@/lib/db";
import { isValidIsraeliNumber } from "@/lib/business-number";
import { isCorporateNumber } from "@/lib/company-registry";
import { DOC_STATUS_LABEL } from "@/lib/verification";
import { VERIFIED_BY_LABEL } from "@/lib/customer/business-verification";
import { decideCustomerVerification } from "../actions";

const FILTERS = [
  { id: "all", label: "הכל" },
  { id: "week", label: "הצטרפו השבוע" },
  { id: "month", label: "הצטרפו החודש" },
  { id: "active", label: "שלחו פנייה" },
  { id: "docs", label: "תעודות לבדיקה" },
  { id: "unverified", label: "לא מאומתות" },
  { id: "suspect", label: "לבדיקה או חסומים" },
] as const;
type FilterId = (typeof FILTERS)[number]["id"];

const DAY = 86_400_000;
const date = (d: Date) => d.toLocaleDateString("he-IL");

/**
 * המסעדות (העסקים) שהצטרפו: מסעדה לא צריכה אישור ופעילה מההרשמה, אז כאן רואים מי הצטרף,
 * האם הוא יכול לשלוח פניות (ח.פ. וטלפון מאומת), וכמה הוא משתמש באתר. חשבונות קנייה של ספקים לא נכללים.
 */
export default async function AdminCustomers({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string; q?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const filter: FilterId = FILTERS.some((f) => f.id === params.filter) ? (params.filter as FilterId) : "all";
  const q = (params.q ?? "").trim();
  const now = Date.now();
  const contains = { contains: q, mode: "insensitive" as const };

  const where = {
    ownerSupplierId: null,
    ...(filter === "week" ? { createdAt: { gte: new Date(now - 7 * DAY) } } : {}),
    ...(filter === "month" ? { createdAt: { gte: new Date(now - 30 * DAY) } } : {}),
    ...(filter === "active" ? { negotiations: { some: {} } } : {}),
    ...(filter === "docs" ? { document: { is: { status: "PENDING" as const } } } : {}),
    ...(filter === "unverified" ? { verifiedAt: null } : {}),
    ...(filter === "suspect" ? { OR: [{ suspectAt: { not: null } }, { blockedAt: { not: null } }] } : {}),
    ...(q
      ? {
          AND: [
            {
              OR: [
                { businessName: contains },
                { city: contains },
                { companyNumber: { contains: q } },
                { users: { some: { email: contains } } },
              ],
            },
          ],
        }
      : {}),
  };

  const [customers, total, joinedWeek, joinedMonth] = await Promise.all([
    db.customer.findMany({
      where,
      select: {
        id: true,
        businessName: true,
        businessType: true,
        cuisine: true,
        city: true,
        address: true,
        companyNumber: true,
        suspectReason: true,
        blockedAt: true,
        registryName: true,
        registryStatus: true,
        registryActive: true,
        registryCheckedAt: true,
        verifiedAt: true,
        verifiedBy: true,
        document: { select: { id: true, fileName: true, status: true, rejectReason: true, updatedAt: true } },
        createdAt: true,
        region: { select: { name: true } },
        users: {
          select: { name: true, email: true, phone: true, phoneVerifiedAt: true },
          orderBy: [{ isManager: "desc" }, { createdAt: "asc" }],
        },
        baskets: { select: { createdAt: true }, orderBy: { createdAt: "desc" }, take: 1 },
        _count: { select: { baskets: true, negotiations: true, invoices: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 300,
    }),
    db.customer.count({ where: { ownerSupplierId: null } }),
    db.customer.count({ where: { ownerSupplierId: null, createdAt: { gte: new Date(now - 7 * DAY) } } }),
    db.customer.count({ where: { ownerSupplierId: null, createdAt: { gte: new Date(now - 30 * DAY) } } }),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-bold">מסעדות</h1>
        <p className="text-sm text-muted">
          מסעדה לא צריכה אישור: היא פעילה מרגע ההרשמה. כדי לשלוח פנייה לספק היא צריכה ח.פ. שמור, וטלפון מאומת כשאימות
          SMS מופעל.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {(
          [
            ["כל המסעדות", total],
            ["הצטרפו השבוע", joinedWeek],
            ["הצטרפו ב-30 יום", joinedMonth],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-border bg-surface p-4">
            <p className="text-sm text-muted">{label}</p>
            <p className="text-2xl font-bold">{value.toLocaleString("he-IL")}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="סינון" className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <Link
              key={f.id}
              href={`/admin/customers${f.id === "all" ? "" : `?filter=${f.id}`}`}
              aria-current={f.id === filter ? "page" : undefined}
              className={`rounded-full border px-3 py-1 text-sm ${f.id === filter ? "border-accent bg-accent-soft font-medium" : "border-border bg-surface"}`}
            >
              {f.label}
            </Link>
          ))}
        </nav>
        <form className="flex gap-2">
          {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
          <input
            name="q"
            defaultValue={q}
            placeholder="שם, עיר, ח.פ. או אימייל"
            aria-label="חיפוש מסעדה"
            className="rounded-md border border-border bg-surface px-3 py-1.5 text-sm"
          />
          <button className="rounded-md border border-border bg-surface px-3 py-1.5 text-sm">חיפוש</button>
        </form>
      </div>

      {customers.length === 0 ? (
        <p className="text-sm text-muted">אין מסעדות ברשימה הזו.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {customers.map((c) => {
            const manager = c.users[0];
            const lastBasket = c.baskets[0]?.createdAt;
            const verified = c.users.some((u) => u.phoneVerifiedAt);
            const flags = [
              !c.companyNumber && "חסר ח.פ. (לא יכולה לשלוח פניות)",
              c.companyNumber && !isValidIsraeliNumber(c.companyNumber) && "ח.פ. לא עובר בדיקת ספרת ביקורת",
              c.suspectReason && `לבדיקה: ${c.suspectReason}`,
              c.blockedAt && `חסומה מ-${date(c.blockedAt)}`,
            ].filter(Boolean) as string[];
            return (
              <li key={c.id} className="flex flex-col gap-2 rounded-lg border border-border bg-surface p-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-semibold">
                    {c.businessName}
                    <span className="ms-2 text-sm font-normal text-muted">
                      {c.cuisine ? `${c.businessType} · ${c.cuisine}` : c.businessType}
                    </span>
                  </span>
                  <span className="text-sm text-muted">הצטרפה {date(c.createdAt)}</span>
                </div>
                <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                  <div className="flex gap-2">
                    <dt className="w-20 shrink-0 text-muted">מיקום</dt>
                    <dd>
                      {c.city} · {c.region.name}
                      {c.address ? ` · ${c.address}` : ""}
                    </dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-20 shrink-0 text-muted">ח.פ.</dt>
                    <dd dir="ltr" className="text-end sm:text-start">
                      {c.companyNumber ?? "—"}
                    </dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-20 shrink-0 text-muted">איש קשר</dt>
                    <dd className="min-w-0 break-words">
                      {manager ? (
                        <>
                          {manager.name} ·{" "}
                          <a href={`mailto:${manager.email}`} className="text-accent-text" dir="ltr">
                            {manager.email}
                          </a>
                          {manager.phone ? (
                            <>
                              {" · "}
                              <span dir="ltr">{manager.phone}</span>
                            </>
                          ) : null}
                          {verified ? " · טלפון מאומת" : " · טלפון לא מאומת"}
                        </>
                      ) : (
                        "—"
                      )}
                    </dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-20 shrink-0 text-muted">שימוש</dt>
                    <dd>
                      {c._count.baskets} סלים · {c._count.invoices} חשבוניות · {c._count.negotiations} פניות לספקים
                      {lastBasket ? ` · סל אחרון ${date(lastBasket)}` : ""}
                      {c.users.length > 1 ? ` · ${c.users.length} משתמשים` : ""}
                    </dd>
                  </div>
                  <div className="flex gap-2 sm:col-span-2">
                    <dt className="w-20 shrink-0 text-muted">אימות</dt>
                    <dd className="flex min-w-0 flex-col gap-1">
                      <span>
                        {c.verifiedAt ? (
                          <span className="rounded bg-good-soft px-2 py-0.5 text-good">
                            עסק מאומת ✓ {c.verifiedBy ? VERIFIED_BY_LABEL[c.verifiedBy] : ""} · {date(c.verifiedAt)}
                          </span>
                        ) : (
                          "טרם אומת"
                        )}
                      </span>
                      <span className="text-muted">
                        רשם החברות:{" "}
                        {!c.companyNumber
                          ? "אין ח.פ."
                          : !isCorporateNumber(c.companyNumber)
                            ? "עוסק מורשה, אין מאגר פתוח (נדרשת תעודה)"
                            : c.registryCheckedAt
                              ? `${c.registryName ? `"${c.registryName}" · ` : ""}${c.registryStatus ?? ""} · נבדק ${date(c.registryCheckedAt)}${c.registryActive && !c.verifiedAt ? " · השם לא תואם, בדקו ידנית" : ""}`
                              : "עוד לא נבדק (המאגר לא ענה)"}
                      </span>
                      {c.document && (
                        <span>
                          תעודה:{" "}
                          <a
                            href={`/api/customer-documents/${c.document.id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-accent-text underline"
                          >
                            {c.document.fileName}
                          </a>{" "}
                          <span className="text-muted">
                            · {DOC_STATUS_LABEL[c.document.status]} · הועלתה {date(c.document.updatedAt)}
                            {c.document.rejectReason ? ` · ${c.document.rejectReason}` : ""}
                          </span>
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>
                <form action={decideCustomerVerification} className="flex flex-wrap items-center gap-2 text-sm">
                  <input type="hidden" name="customerId" value={c.id} />
                  {c.document?.status === "PENDING" && (
                    <>
                      <button
                        name="decision"
                        value="APPROVE_DOC"
                        className="rounded-full bg-accent px-3 py-1 font-medium text-accent-ink"
                      >
                        אישור התעודה
                      </button>
                      <input
                        name="reason"
                        placeholder="סיבת דחייה (המסעדה תראה)"
                        aria-label={`סיבת דחיית התעודה של ${c.businessName}`}
                        className="min-w-0 flex-1 rounded-md border border-border bg-surface px-2 py-1"
                      />
                      <button name="decision" value="REJECT_DOC" className="rounded-full border border-border px-3 py-1">
                        דחיית התעודה
                      </button>
                    </>
                  )}
                  {!c.verifiedAt && c.registryActive && (
                    <button name="decision" value="VERIFY" className="rounded-full border border-border px-3 py-1">
                      אימות ידני (השם ברשם תואם)
                    </button>
                  )}
                  {c.verifiedAt && (
                    <button name="decision" value="UNVERIFY" className="rounded-full border border-border px-3 py-1">
                      ביטול אימות
                    </button>
                  )}
                  {c.companyNumber && isCorporateNumber(c.companyNumber) && (
                    <button name="decision" value="RECHECK" className="rounded-full border border-border px-3 py-1">
                      בדיקה חוזרת ברשם החברות
                    </button>
                  )}
                </form>
                {flags.length > 0 && (
                  <ul className="flex flex-wrap gap-2 text-xs">
                    {flags.map((f) => (
                      <li key={f} className="rounded-full bg-[#fff4c2] px-2 py-0.5 text-[#6b5500]">
                        {f}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-xs text-muted">
        חסימה או שחרור של מסעדה חשודה נעשים בדף{" "}
        <Link href="/admin/users?suspect=1" className="text-accent-text">
          משתמשים
        </Link>
        .
      </p>
    </div>
  );
}
