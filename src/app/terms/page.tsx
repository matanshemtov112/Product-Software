import { LegalPage } from "@/components/legal/legal-page";
import text from "@/content/legal/terms";
import { LEGAL_DOCS } from "@/lib/legal/documents";

export const metadata = { title: "תנאי שימוש למסעדות ולעסקים" };

export default function Page() {
  return (
    <LegalPage
      title="תנאי שימוש למסעדות ולעסקים"
      version={LEGAL_DOCS.TERMS.version}
      intro="לעסקים שמשווים מחירים ושולחים פניות לספקים. מאשרים אותם בהרשמה כעסק."
      text={text}
    />
  );
}
