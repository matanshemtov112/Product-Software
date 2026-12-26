import type { ReactNode } from "react";
import type { OptionalCategory } from "@/lib/cookies/consent";
import { hasConsent } from "@/lib/cookies/server";

/**
 * עוטף כל דבר שאינו הכרחי (סקריפט סטטיסטיקה, פיקסל שיווק, עוגיית העדפות).
 * לא מרנדר כלום עד שהמבקר הסכים לקטגוריה. דוגמה:
 *   <ConsentGate category="analytics"><Script src="..." /></ConsentGate>
 */
export async function ConsentGate({ category, children }: { category: OptionalCategory; children: ReactNode }) {
  return (await hasConsent(category)) ? <>{children}</> : null;
}
