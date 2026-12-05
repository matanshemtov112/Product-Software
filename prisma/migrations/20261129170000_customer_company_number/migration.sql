-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "companyNumber" TEXT,
ADD COLUMN     "blockedAt" TIMESTAMP(3),
ADD COLUMN     "suspectAt" TIMESTAMP(3),
ADD COLUMN     "suspectReason" TEXT;

-- CreateIndex
CREATE INDEX "Customer_companyNumber_idx" ON "Customer"("companyNumber");

