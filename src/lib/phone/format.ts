/** טלפון נייד ישראלי (05X) בפורמט בינלאומי +9725XXXXXXXX, או null אם זה לא נייד ישראלי תקין */
export function israeliMobile(value: string | null | undefined): string | null {
  let digits = (value ?? "").replace(/\D/g, "");
  if (digits.startsWith("00972")) digits = digits.slice(5);
  else if (digits.startsWith("972")) digits = digits.slice(3);
  else if (digits.startsWith("0")) digits = digits.slice(1);
  return /^5\d{8}$/.test(digits) ? `+972${digits}` : null;
}

/** לתצוגה ולשמירה בחשבון: 052-1234567 */
export function displayMobile(e164: string): string {
  const local = `0${e164.replace(/^\+972/, "")}`;
  return `${local.slice(0, 3)}-${local.slice(3)}`;
}

/** לתצוגה חלקית במסך האימות: 052-***4567 */
export function maskedMobile(e164: string): string {
  const d = displayMobile(e164);
  return `${d.slice(0, 4)}***${d.slice(-4)}`;
}
