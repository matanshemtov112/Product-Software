-- CreateEnum
CREATE TYPE "BillingStatus" AS ENUM ('NOT_READY', 'OK', 'OVERDUE');

-- CreateEnum
CREATE TYPE "ChargeStatus" AS ENUM ('PENDING', 'PAID', 'FAILED', 'WAIVED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "LegalDocument" ADD VALUE 'CONTACT_SHARING';
ALTER TYPE "LegalDocument" ADD VALUE 'PAYMENT_ANNEX';

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "chargeId" TEXT;

-- AlterTable
ALTER TABLE "Supplier" ADD COLUMN     "billingStatus" "BillingStatus" NOT NULL DEFAULT 'NOT_READY';

-- CreateTable
CREATE TABLE "SupplierCard" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "last4" TEXT NOT NULL,
    "brand" TEXT,
    "expMonth" INTEGER NOT NULL,
    "expYear" INTEGER NOT NULL,
    "addedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupplierCard_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupplierCharge" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "leadCount" INTEGER NOT NULL,
    "amountAgorot" INTEGER NOT NULL,
    "vatAgorot" INTEGER NOT NULL,
    "totalAgorot" INTEGER NOT NULL,
    "status" "ChargeStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastAttemptAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "providerRef" TEXT,
    "failureReason" TEXT,
    "invoiceUrl" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupplierCharge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SupplierCard_supplierId_key" ON "SupplierCard"("supplierId");

-- CreateIndex
CREATE INDEX "SupplierCharge_status_idx" ON "SupplierCharge"("status");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierCharge_supplierId_month_key" ON "SupplierCharge"("supplierId", "month");

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_chargeId_fkey" FOREIGN KEY ("chargeId") REFERENCES "SupplierCharge"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierCard" ADD CONSTRAINT "SupplierCard_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierCharge" ADD CONSTRAINT "SupplierCharge_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

