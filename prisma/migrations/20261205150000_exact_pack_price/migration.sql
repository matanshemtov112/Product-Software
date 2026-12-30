-- מחיר מדויק לאריזה: הספק מזין מחיר לאריזה, והוא נשמר כפי שהוזן (המחיר ליחידה נשאר מעוגל לאגורה להשוואות)
ALTER TABLE "OfferPrice" ADD COLUMN "packPriceAgorot" INTEGER,
ADD COLUMN "pricedPackSize" DOUBLE PRECISION;
