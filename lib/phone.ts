/** An Indian mobile number as its 10 digits, or "" if it is not one. Accepts +91, 91 or 0 in front, spaces and dashes. */
export function indianMobile(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const m = raw.replace(/[\s-]/g, "").match(/^(?:\+?91|0)?([6-9]\d{9})$/);
  return m ? m[1] : "";
}
