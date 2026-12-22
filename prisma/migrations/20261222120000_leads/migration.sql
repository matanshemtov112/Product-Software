-- פניות כלידים (2026-12-22): הספק מחויב לפי פנייה, לפי שווי הסל. בשלב הזה רק סופרים, בלי גבייה.
-- CreateEnum
CREATE TYPE "LeadDisputeStatus" AS ENUM ('OPEN', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "LeadEventKind" AS ENUM ('FORM_OPENED', 'SENT', 'SUPPLIER_OPENED', 'SUPPLIER_CALL', 'SUPPLIER_WHATSAPP', 'SUPPLIER_EMAIL', 'CUSTOMER_CONFIRMED_YES', 'CUSTOMER_CONFIRMED_NO');

-- AlterTable
ALTER TABLE "Supplier" ADD COLUMN     "leadMinValueAgorot" INTEGER,
ADD COLUMN     "leadMonthlyCap" INTEGER;

-- CreateTable
CREATE TABLE "Lead" (
    "id" TEXT NOT NULL,
    "inquiryId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "valueAgorot" INTEGER NOT NULL,
    "billable" BOOLEAN NOT NULL DEFAULT true,
    "notBillableReason" TEXT,
    "priceAgorot" INTEGER,
    "consentAt" TIMESTAMP(3) NOT NULL,
    "consentVersion" TEXT NOT NULL,
    "supplierOpenedAt" TIMESTAMP(3),
    "supplierContactedAt" TIMESTAMP(3),
    "customerConfirmed" BOOLEAN,
    "customerConfirmedAt" TIMESTAMP(3),
    "disputeReason" TEXT,
    "disputedAt" TIMESTAMP(3),
    "disputeStatus" "LeadDisputeStatus",
    "disputeDecidedAt" TIMESTAMP(3),
    "disputeNote" TEXT,

    CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeadEvent" (
    "id" TEXT NOT NULL,
    "kind" "LeadEventKind" NOT NULL,
    "supplierId" TEXT NOT NULL,
    "customerId" TEXT,
    "inquiryId" TEXT,
    "basketId" TEXT,
    "via" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeadEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Lead_inquiryId_key" ON "Lead"("inquiryId");

-- CreateIndex
CREATE INDEX "Lead_supplierId_createdAt_idx" ON "Lead"("supplierId", "createdAt");

-- CreateIndex
CREATE INDEX "Lead_customerId_supplierId_createdAt_idx" ON "Lead"("customerId", "supplierId", "createdAt");

-- CreateIndex
CREATE INDEX "Lead_disputeStatus_idx" ON "Lead"("disputeStatus");

-- CreateIndex
CREATE INDEX "LeadEvent_supplierId_createdAt_idx" ON "LeadEvent"("supplierId", "createdAt");

-- CreateIndex
CREATE INDEX "LeadEvent_supplierId_kind_createdAt_idx" ON "LeadEvent"("supplierId", "kind", "createdAt");

-- CreateIndex
CREATE INDEX "LeadEvent_inquiryId_kind_idx" ON "LeadEvent"("inquiryId", "kind");

-- CreateIndex
CREATE INDEX "LeadEvent_createdAt_idx" ON "LeadEvent"("createdAt");

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_inquiryId_fkey" FOREIGN KEY ("inquiryId") REFERENCES "NegotiationRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadEvent" ADD CONSTRAINT "LeadEvent_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- טבלאות חדשות: גם הן מוגנות ב-RLS (ראו 20261204180000_enable_rls)
ALTER TABLE "Lead" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LeadEvent" ENABLE ROW LEVEL SECURITY;
