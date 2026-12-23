/**
 * เลขรุ่นของ firestore.rules คำนวณจากเนื้อหาของไฟล์เอง
 *
 * กติกาบอกเลขรุ่นของตัวเองผ่าน match /rulesVersion/{version} ตัวตรวจหลังขึ้นระบบจึงถามฐานข้อมูลจริงได้ว่า
 * กติกาที่ทำงานอยู่ตรงกับไฟล์ใน repo หรือไม่ โดยไม่ต้องมีสิทธิ์เข้าโปรเจกต์
 *
 * ใช้งาน: npm run rules:stamp   ปรับเลขในไฟล์ให้ตรงหลังแก้กติกา (npm test ฟ้องเมื่อลืม)
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const RULES_FILE = fileURLToPath(new URL('../firestore.rules', import.meta.url));

const STAMP = /(allow get: if version == ')([0-9a-f]{12})(';)/;

/** เลขรุ่นที่เขียนอยู่ในไฟล์ */
export function readStamp(text) {
  const match = STAMP.exec(text);
  if (!match) throw new Error('ไม่พบเลขรุ่นใน firestore.rules');
  return match[2];
}

/** เลขรุ่นที่ถูกต้องของเนื้อหานี้ (ไม่นับตัวเลขรุ่นเอง และไม่สนรูปแบบการขึ้นบรรทัดใหม่) */
export function computeStamp(text) {
  const content = text.replace(/\r\n/g, '\n').replace(STAMP, '$1$3');
  return createHash('sha256').update(content, 'utf8').digest('hex').slice(0, 12);
}

export function stampRules(text) {
  readStamp(text);
  return text.replace(STAMP, `$1${computeStamp(text)}$3`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const text = readFileSync(RULES_FILE, 'utf8');
  const stamped = stampRules(text);
  if (stamped !== text) writeFileSync(RULES_FILE, stamped);
  console.log(`firestore.rules รุ่น ${readStamp(stamped)}${stamped === text ? ' (ตรงอยู่แล้ว)' : ''}`);
}
