import { BrandLoader } from "@/components/brand-logo";

/** מסך טעינה בזמן מעבר בין דפים: מופיע מיד בלחיצה, עד שהדף עצמו מוכן */
export function PageSkeleton() {
  return <BrandLoader />;
}
