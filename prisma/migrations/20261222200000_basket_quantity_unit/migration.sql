-- יחידת הכמות שהלקוח בחר בסל: יחידה, קרטון או משטח
CREATE TYPE "QuantityUnit" AS ENUM ('BASE', 'CARTON', 'PALLET');

ALTER TABLE "BasketItem" ADD COLUMN "quantityUnit" "QuantityUnit" NOT NULL DEFAULT 'BASE',
ADD COLUMN "unitsPerPack" DOUBLE PRECISION;
