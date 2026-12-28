import { BUSINESS_EMAIL } from "@/lib/legal/company";

/**
 * פרטי הפנייה בנושאי פרטיות שמוצגים בדף הפרטיות ובדף "המידע שלי".
 * נקבעים במשתני סביבה; עד שעורך הדין יסגור את פרטי המפעיל, מוצג מקום שמור ברור.
 */
export function privacyContact() {
  return {
    email: process.env.PRIVACY_CONTACT_EMAIL || BUSINESS_EMAIL,
    /** שם המפעיל (בעל המאגר) כפי שיופיע במדיניות */
    controller: process.env.SENDER_NAME || "[שם המפעיל וח.פ. — להשלמה ע״י עו״ד]",
    address: process.env.SENDER_ADDRESS || "[כתובת המפעיל — להשלמה]",
    configured: true,
  };
}
