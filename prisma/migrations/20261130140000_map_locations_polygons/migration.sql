-- CreateEnum
CREATE TYPE "AreaShape" AS ENUM ('CIRCLE', 'POLYGON');

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "locationPinned" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "DeliveryArea" ADD COLUMN     "polygon" JSONB,
ADD COLUMN     "shape" "AreaShape" NOT NULL DEFAULT 'CIRCLE';

-- AlterTable
ALTER TABLE "Supplier" ADD COLUMN     "lat" DOUBLE PRECISION,
ADD COLUMN     "lng" DOUBLE PRECISION,
ADD COLUMN     "locationAddress" TEXT;

