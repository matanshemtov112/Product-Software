-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "invoiceDeclinedAt" TIMESTAMP(3),
ADD COLUMN     "invoiceId" TEXT,
ADD COLUMN     "invoiceUploadedAt" TIMESTAMP(3);
