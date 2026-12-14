-- CreateEnum
CREATE TYPE "PromiseKept" AS ENUM ('YES', 'PARTIAL', 'NO');

-- AlterEnum
ALTER TYPE "NotificationKind" ADD VALUE 'ORDER_FEEDBACK_REQUEST';

-- AlterTable
ALTER TABLE "NegotiationRequest" ADD COLUMN     "firstOrderDeliveredAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "OrderFeedback" (
    "id" TEXT NOT NULL,
    "inquiryId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "answer" "PromiseKept" NOT NULL,
    "note" TEXT,
    "stars" INTEGER,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "adminSeenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OrderFeedback_inquiryId_key" ON "OrderFeedback"("inquiryId");

-- CreateIndex
CREATE INDEX "OrderFeedback_supplierId_createdAt_idx" ON "OrderFeedback"("supplierId", "createdAt");

-- CreateIndex
CREATE INDEX "OrderFeedback_adminSeenAt_createdAt_idx" ON "OrderFeedback"("adminSeenAt", "createdAt");

-- AddForeignKey
ALTER TABLE "OrderFeedback" ADD CONSTRAINT "OrderFeedback_inquiryId_fkey" FOREIGN KEY ("inquiryId") REFERENCES "NegotiationRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderFeedback" ADD CONSTRAINT "OrderFeedback_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderFeedback" ADD CONSTRAINT "OrderFeedback_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE CASCADE ON UPDATE CASCADE;
