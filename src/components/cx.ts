/** รวมชื่อ class โดยข้ามค่าที่เป็น false/null/undefined */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}
