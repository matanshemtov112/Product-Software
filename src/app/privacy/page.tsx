import { LegalPage } from "@/components/legal/legal-page";
import text from "@/content/legal/privacy";
import { LEGAL_DOCS } from "@/lib/legal/documents";

export const metadata = { title: "מדיניות פרטיות" };

export default function Page() {
  return (
    <LegalPage
      title="מדיניות פרטיות"
      version={LEGAL_DOCS.PRIVACY.version}
      intro="איזה מידע נאסף, למה, למי הוא מועבר וכמה זמן הוא נשמר. חלה על עסקים ועל ספקים."
      text={text}
    />
  );
}
