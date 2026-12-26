-- CreateTable
CREATE TABLE "AgentUsage" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "side" TEXT NOT NULL,
    "customerId" TEXT,
    "supplierId" TEXT,
    "day" TEXT NOT NULL,
    "messages" INTEGER NOT NULL DEFAULT 0,
    "inputTokens" INTEGER NOT NULL DEFAULT 0,
    "outputTokens" INTEGER NOT NULL DEFAULT 0,
    "cacheReadTokens" INTEGER NOT NULL DEFAULT 0,
    "cacheWriteTokens" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgentUsage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AgentUsage_customerId_day_idx" ON "AgentUsage"("customerId", "day");

-- CreateIndex
CREATE INDEX "AgentUsage_supplierId_day_idx" ON "AgentUsage"("supplierId", "day");

-- CreateIndex
CREATE INDEX "AgentUsage_day_idx" ON "AgentUsage"("day");

-- CreateIndex
CREATE UNIQUE INDEX "AgentUsage_userId_side_day_key" ON "AgentUsage"("userId", "side", "day");

