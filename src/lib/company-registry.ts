/**
 * בדיקת ח.פ. מול מאגר החברות הפתוח של רשם החברות (data.gov.il, ממשק CKAN).
 * רק מספרי תאגיד (מתחילים ב־5) נמצאים במאגר; עוסק מורשה הוא מספר ת.ז. ואין לו מאגר פתוח.
 * כבוי עם COMPANY_REGISTRY=off. כשהמאגר לא עונה מחזירים "לא נבדק" ולא חוסמים אף אחד.
 */
export const REGISTRY_RESOURCE_ID = "f004176c-b85f-4542-8901-7b3176f9a054";
const API = "https://data.gov.il/api/3/action/datastore_search";

export type RegistryResult =
  | { kind: "FOUND"; name: string; status: string; active: boolean }
  | { kind: "NOT_FOUND" }
  | { kind: "NOT_COMPANY" }
  | { kind: "UNAVAILABLE"; reason: string };

/** מספר תאגיד (חברה, שותפות, עמותה) מתחיל ב־5; אחרת זה עוסק מורשה לפי ת.ז. */
export const isCorporateNumber = (n: string) => /^5\d{8}$/.test(n);

export const registryEnabled = () => process.env.COMPANY_REGISTRY !== "off";

type Row = Record<string, unknown>;

const field = (row: Row, test: (key: string) => boolean) => {
  const key = Object.keys(row).find(test);
  return key ? String(row[key] ?? "").trim() : "";
};

/** קורא שורה מהמאגר בלי להניח שמות שדות מדויקים: "מספר חברה", "שם חברה", "סטטוס חברה" */
export function parseRegistryRow(row: Row): { number: string; name: string; status: string } {
  return {
    number: field(row, (k) => k.includes("מספר") && k.includes("חברה")).replace(/\D/g, ""),
    name: fixQuotes(field(row, (k) => k.includes("שם") && k.includes("חברה") && !k.includes("אנגלית"))),
    status: fixQuotes(field(row, (k) => k.includes("סטטוס") && !k.includes("תת") && !k.includes("קוד"))),
  };
}

/**
 * חברה פעילה: "פעילה" או "פעילה זמנית". לא פעילה: "מחוסלת", "מחוקה", "נגרעה מהמרשם", "בפרוק",
 * וגם "פעילה/בפירוק - ..." (בכינוס נכסים או בהסדר)
 */
export const isActiveStatus = (status: string) => {
  const s = status.trim();
  return s === "פעילה" || s === "פעילה זמנית";
};

/** המאגר כותב גרשיים כ־~ ("בע~מ"); מחזירים לגרשיים */
const fixQuotes = (text: string) => text.replace(/~/g, "״");

async function query(params: Record<string, string>, fetcher: typeof fetch): Promise<Row[]> {
  const url = `${API}?${new URLSearchParams({ resource_id: REGISTRY_RESOURCE_ID, limit: "5", ...params })}`;
  const res = await fetcher(url, { signal: AbortSignal.timeout(6000), headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = (await res.json()) as { success?: boolean; result?: { records?: Row[] } };
  if (!body.success) throw new Error("המאגר החזיר שגיאה");
  return body.result?.records ?? [];
}

export async function lookupCompany(companyNumber: string, fetcher: typeof fetch = fetch): Promise<RegistryResult> {
  if (!isCorporateNumber(companyNumber)) return { kind: "NOT_COMPANY" };
  if (!registryEnabled()) return { kind: "UNAVAILABLE", reason: "הבדיקה כבויה" };
  try {
    let rows: Row[];
    try {
      rows = await query({ filters: JSON.stringify({ "מספר חברה": companyNumber }) }, fetcher);
    } catch {
      // אם שם השדה השתנה במאגר: חיפוש חופשי, ובודקים שהמספר תואם
      rows = await query({ q: companyNumber }, fetcher);
    }
    const row = rows.map(parseRegistryRow).find((r) => r.number.replace(/^0+/, "") === companyNumber.replace(/^0+/, ""));
    if (!row) return { kind: "NOT_FOUND" };
    return { kind: "FOUND", name: row.name, status: row.status, active: isActiveStatus(row.status) };
  } catch (e) {
    return { kind: "UNAVAILABLE", reason: e instanceof Error ? e.message : "שגיאה" };
  }
}

/** השוואת שם: בלי בע״מ, גרשיים, סימנים ורווחים. אחד מכיל את השני = תואם */
export function normalizeBusinessName(name: string): string {
  return name
    .replace(/בע["״'׳]?מ/g, "")
    .replace(/\(.*?\)/g, "")
    .replace(/[^\p{L}\p{N}]/gu, "")
    .toLowerCase();
}

export function namesMatch(a: string, b: string): boolean {
  const x = normalizeBusinessName(a);
  const y = normalizeBusinessName(b);
  if (x.length < 2 || y.length < 2) return false;
  return x.includes(y) || y.includes(x);
}
