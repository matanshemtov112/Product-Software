import { db } from "@/lib/db";

/**
 * "הורדת המידע שלי" (זכות העיון): כל מה שנשמר על המשתמש ועל העסק שלו, כקובץ JSON.
 * בלי סודות (סיסמה מגובבת, סוד אימות דו-שלבי, קודי גיבוי) ובלי מידע של עסקים אחרים.
 */
export async function buildDataExport(userId: string) {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      phoneVerifiedAt: true,
      role: true,
      teamRole: true,
      createdAt: true,
      marketingConsentAt: true,
      marketingConsentSource: true,
      totpEnabledAt: true,
      deletionRequestedAt: true,
      customerId: true,
      supplierId: true,
      notificationPreferences: { select: { category: true, inApp: true, email: true } },
    },
  });
  const [acceptances, activity, emails] = await Promise.all([
    db.termsAcceptance.findMany({
      where: { userId },
      select: { document: true, version: true, acceptedAt: true, ip: true, userAgent: true, method: true },
      orderBy: { acceptedAt: "asc" },
    }),
    db.auditLog.findMany({
      where: { userId },
      select: { action: true, targetType: true, createdAt: true, ip: true },
      orderBy: { createdAt: "desc" },
      take: 2000,
    }),
    db.emailMessage.findMany({
      where: { userId },
      select: { to: true, subject: true, text: true, status: true, createdAt: true, sentAt: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    note: "כל המידע שנשמר עליכם ועל העסק שלכם במערכת. סכומים באגורות, ללא מע״מ.",
    user,
    termsAcceptances: acceptances,
    activityLog: activity,
    emails,
    business: user.customerId ? await customerData(user.customerId) : null,
    supplier: user.supplierId ? await supplierData(user.supplierId) : null,
  };
}

async function customerData(customerId: string) {
  return db.customer.findUnique({
    where: { id: customerId },
    select: {
      businessName: true,
      companyNumber: true,
      businessType: true,
      city: true,
      address: true,
      lat: true,
      lng: true,
      cuisine: true,
      kosherRequired: true,
      preference: true,
      totalVolumeMinAgorot: true,
      totalVolumeMaxAgorot: true,
      monthlyBudgetAgorot: true,
      createdAt: true,
      region: { select: { name: true } },
      users: { where: { deletedAt: null }, select: { name: true, email: true, teamRole: true } },
      baskets: {
        select: {
          name: true,
          createdAt: true,
          savedAt: true,
          deliveriesPerMonth: true,
          currentSupplierName: true,
          items: {
            select: {
              monthlyQuantity: true,
              currentUnitPriceAgorot: true,
              currentSupplierName: true,
              product: { select: { name: true } },
            },
          },
        },
      },
      invoices: {
        select: { supplierName: true, invoiceDate: true, discountPct: true, lines: true, createdAt: true },
      },
      negotiations: {
        select: {
          createdAt: true,
          supplier: { select: { companyName: true } },
          message: true,
          customerProfile: true,
          status: true,
          reply: true,
          totalAgorot: true,
          outcome: true,
          outcomeAt: true,
        },
      },
      matchRequests: {
        select: {
          createdAt: true,
          supplier: { select: { companyName: true } },
          message: true,
          customerProfile: true,
          status: true,
          reveal: true,
          supplierNote: true,
          outcome: true,
        },
      },
      reviews: { select: { supplier: { select: { companyName: true } }, overall: true, text: true, createdAt: true } },
      priceViolations: { select: { createdAt: true, status: true } },
      supplierBlocks: { select: { supplier: { select: { companyName: true } }, mode: true, createdAt: true } },
      alerts: true,
      cardHolds: { select: { amountAgorot: true, status: true, createdAt: true } },
      demandSignals: { select: { kind: true, day: true, product: { select: { name: true } } } },
      notifications: { select: { title: true, body: true, createdAt: true, read: true } },
    },
  });
}

async function supplierData(supplierId: string) {
  return db.supplier.findUnique({
    where: { id: supplierId },
    select: {
      companyName: true,
      companyNumber: true,
      contactEmail: true,
      contactPhone: true,
      whatsappPhone: true,
      status: true,
      verifiedAt: true,
      verifiedUntil: true,
      createdAt: true,
      users: { where: { deletedAt: null }, select: { name: true, email: true, teamRole: true } },
      documents: { select: { kind: true, fileName: true, status: true, validUntil: true, createdAt: true } },
      offers: {
        select: {
          product: { select: { name: true } },
          supplierProductName: true,
          supplierSku: true,
          brand: true,
          packSize: true,
          archivedAt: true,
          prices: { select: { unitPriceAgorot: true, packPriceAgorot: true, validFrom: true, validTo: true } },
        },
      },
    },
  });
}
