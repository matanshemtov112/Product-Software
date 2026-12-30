-- אימות מסעדות: בדיקה מול רשם החברות ותעודת עוסק שצוות הפלטפורמה מאשר
ALTER TABLE "Customer" ADD COLUMN "registryName" TEXT,
ADD COLUMN "registryStatus" TEXT,
ADD COLUMN "registryActive" BOOLEAN,
ADD COLUMN "registryCheckedAt" TIMESTAMP(3),
ADD COLUMN "verifiedAt" TIMESTAMP(3),
ADD COLUMN "verifiedBy" TEXT;

CREATE TABLE "CustomerDocument" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "contentType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "status" "DocumentStatus" NOT NULL DEFAULT 'PENDING',
    "rejectReason" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CustomerDocument_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CustomerDocument_customerId_key" ON "CustomerDocument"("customerId");
CREATE INDEX "CustomerDocument_status_updatedAt_idx" ON "CustomerDocument"("status", "updatedAt");

ALTER TABLE "CustomerDocument" ADD CONSTRAINT "CustomerDocument_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- כמו בשאר הטבלאות: גישה רק דרך השרת
ALTER TABLE "CustomerDocument" ENABLE ROW LEVEL SECURITY;
