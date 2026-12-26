-- הסתרה ומחיקה של תשובות "הספק עמד במה שהבטיח?" על ידי מנהל (2026-12-25). אף אחד לא יכול לשנות תשובה שנשלחה
ALTER TABLE "OrderFeedback" ADD COLUMN "hiddenAt" TIMESTAMP(3);
ALTER TABLE "OrderFeedback" ADD COLUMN "deletedAt" TIMESTAMP(3);
