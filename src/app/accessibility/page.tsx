import { LegalPage } from "@/components/legal/legal-page";
import text from "@/content/legal/accessibility";

export const metadata = { title: "הצהרת נגישות" };

export default function Page() {
  return <LegalPage title="הצהרת נגישות" text={text} />;
}
