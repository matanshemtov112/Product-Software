/**
 * פרטי החברה שמופיעים במסמכים המשפטיים ({{companyName}} וכו׳ בנוסח שב-src/content/legal).
 * נקבעים במשתני סביבה. עד שממלאים אותם מוצג "[להשלמה]".
 */
const MISSING = "[להשלמה]";

/** האימייל של העסק לכל הפניות (פרטיות, יצירת קשר, נגישות), אלא אם הוגדר אחר במשתני הסביבה */
export const BUSINESS_EMAIL = "Suppliertrade1@gmail.com";

export function companyDetails() {
  const env = (name: string, fallback?: string) => process.env[name]?.trim() || fallback || MISSING;
  return {
    companyName: env("COMPANY_NAME", process.env.SENDER_NAME),
    companyId: env("COMPANY_ID"),
    address: env("COMPANY_ADDRESS", process.env.SENDER_ADDRESS),
    privacyEmail: env("PRIVACY_CONTACT_EMAIL", BUSINESS_EMAIL),
    contactEmail: env("CONTACT_EMAIL", process.env.SENDER_CONTACT || BUSINESS_EMAIL),
    courtDistrict: env("COURT_DISTRICT"),
    hostingProvider: env("HOSTING_PROVIDER"),
    paymentProvider: env("PAYMENT_PROVIDER_NAME"),
    hostingRegion: env("HOSTING_REGION"),
    phone: env("COMPANY_PHONE"),
    accessibilityName: env("ACCESSIBILITY_COORDINATOR_NAME"),
    accessibilityPhone: env("ACCESSIBILITY_COORDINATOR_PHONE", process.env.COMPANY_PHONE),
    accessibilityEmail: env("ACCESSIBILITY_COORDINATOR_EMAIL", process.env.CONTACT_EMAIL || BUSINESS_EMAIL),
  };
}

export type CompanyDetails = ReturnType<typeof companyDetails>;

/** ממלא את {{שדה}} בנוסח, ומחליף [__] (פרט שעוד לא הוחלט) ב-[להשלמה] */
export function fillDetails(text: string, details: CompanyDetails): string {
  return text
    .replace(/\{\{(\w+)\}\}/g, (all, key: string) => (key in details ? details[key as keyof CompanyDetails] : all))
    .replaceAll("[__]", MISSING);
}
