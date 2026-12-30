-- CreateTable
CREATE TABLE "SiteSetting" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" TEXT,

    CONSTRAINT "SiteSetting_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "GuestCheck" (
    "id" TEXT NOT NULL,
    "ipHash" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "regionId" TEXT NOT NULL,
    "invoicesPerMonth" DOUBLE PRECISION NOT NULL,
    "supplierName" TEXT,
    "invoiceDate" TEXT,
    "discountPct" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "fileCount" INTEGER NOT NULL,
    "lines" JSONB NOT NULL,
    "summary" JSONB NOT NULL,
    "claimedById" TEXT,
    "claimedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GuestCheck_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GuestCheck_ipHash_createdAt_idx" ON "GuestCheck"("ipHash", "createdAt");

-- CreateIndex
CREATE INDEX "GuestCheck_expiresAt_idx" ON "GuestCheck"("expiresAt");
