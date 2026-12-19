-- הספק מאשר שימוש בתמונת המוצר בפס המוצרים במסך הכניסה
ALTER TABLE "OfferImage" ADD COLUMN "landingConsent" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "landingConsentAt" TIMESTAMP(3);
