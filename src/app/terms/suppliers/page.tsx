import { LegalPage } from "@/components/legal/legal-page";
import text from "@/content/legal/supplier-terms";
import { LEGAL_DOCS } from "@/lib/legal/documents";

export const metadata = { title: "הסכם ספקים" };

export default function Page() {
  return (
    <LegalPage
      title="הסכם ספקים"
      version={LEGAL_DOCS.SUPPLIER_TERMS.version}
      intro="לספקים שמציגים מחירון באתר ומקבלים פניות מעסקים. מאשרים אותו בהרשמה כספק."
      text={text}
    />
  );
}
