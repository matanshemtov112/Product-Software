-- תגובת ספק לדיווח על הפרת מחיר (2026-12-25): לספק יש 7 ימים להגיב לפני שהדיווח נספר או מוכרע
ALTER TABLE "PriceViolationReport" ADD COLUMN "supplierResponse" TEXT;
ALTER TABLE "PriceViolationReport" ADD COLUMN "supplierRespondedAt" TIMESTAMP(3);
