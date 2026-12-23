/**
 * ตรวจว่ากติกาความปลอดภัยที่ฐานข้อมูลจริงใช้อยู่เป็นรุ่นเดียวกับ firestore.rules ใน repo และทำงานอยู่
 * ถามฐานข้อมูลแบบผู้ใช้ทั่วไปที่ไม่ได้เข้าสู่ระบบ จึงไม่ต้องมีสิทธิ์ในโปรเจกต์ และไม่เขียนข้อมูลใด ๆ
 *
 * ใช้งาน:
 *   node scripts/database-check.mjs --project <รหัสโปรเจกต์ Firebase>
 *     CI รันก่อนขึ้นเว็บรุ่นใหม่ เว็บที่ต้องใช้กติกาใหม่จึงไม่ขึ้นก่อนกติกา
 *   scripts/postdeploy-check.mjs เรียกรายการตรวจชุดเดียวกันหลังขึ้นเว็บ
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { databaseOf } from './firebase-site.mjs';
import { RULES_FILE, readStamp } from './rules-version.mjs';

const REQUEST_TIMEOUT_MS = 15_000;

/** ถามฐานข้อมูลแบบไม่เข้าสู่ระบบ คืนเลข HTTP ที่กติกาตอบ */
async function askAsStranger(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  const body = await response.text();
  // 403 และ 404 เกิดได้จากโปรเจกต์ที่ยังไม่พร้อมด้วย ซึ่งไม่ใช่คำตอบของกติกา
  if (/does not exist for project/i.test(body)) throw new Error('โปรเจกต์นี้ยังไม่ได้สร้างฐานข้อมูล Firestore');
  if (/has not been used in project|SERVICE_DISABLED/i.test(body)) throw new Error('โปรเจกต์นี้ยังไม่ได้เปิดใช้ Cloud Firestore');
  return response.status;
}

/** เลขรุ่นของกติกาอยู่ในตัวกติกาเอง ถามด้วยเลขที่ตรงได้ 404 (ผ่านกติกา แต่ไม่มีเอกสาร) เลขอื่นได้ 403 */
export async function checkRulesVersion(database) {
  const version = readStamp(readFileSync(RULES_FILE, 'utf8'));
  const status = await askAsStranger(`${database.documentsUrl}/rulesVersion/${version}`);
  if (status === 404) return `รุ่น ${version}`;
  if (status === 403) {
    throw new Error(`กติกาที่ฐานข้อมูลใช้อยู่ไม่ใช่รุ่น ${version} ของ repo ให้ publish firestore.rules ก่อน (ดู docs/database.md)`);
  }
  throw new Error(`ฐานข้อมูลตอบ HTTP ${status}`);
}

/** รายการจองมีชื่อและเบอร์โทรของลูกค้า ผู้ที่ไม่ได้เข้าสู่ระบบต้องอ่านไม่ได้ */
export async function checkBookingsArePrivate(database) {
  const status = await askAsStranger(`${database.documentsUrl}/spaces/main/bookings?pageSize=1`);
  if (status === 403) return 'HTTP 403';
  throw new Error(status === 200 ? 'อ่านรายการจองได้โดยไม่ต้องเข้าสู่ระบบ' : `ฐานข้อมูลตอบ HTTP ${status}`);
}

export const DATABASE_CHECKS = [
  ['กติกาความปลอดภัยที่ฐานข้อมูลใช้อยู่ตรงกับ firestore.rules ของ repo', checkRulesVersion],
  ['ผู้ที่ไม่ได้เข้าสู่ระบบอ่านรายการจองจากฐานข้อมูลตรง ๆ ไม่ได้', checkBookingsArePrivate],
];

async function main(argv) {
  const projectId = argv[argv.indexOf('--project') + 1];
  if (!argv.includes('--project') || !projectId) throw new Error('ต้องระบุโปรเจกต์ด้วย --project <รหัสโปรเจกต์>');
  const database = databaseOf(projectId);
  console.log(`ตรวจฐานข้อมูลของโปรเจกต์ ${projectId}`);
  for (const [name, run] of DATABASE_CHECKS) {
    try {
      console.log(`  ✓ ผ่าน  ${name} — ${await run(database)}`);
    } catch (error) {
      console.log(`  ✗ ไม่ผ่าน  ${name} — ${error.message}`);
      process.exitCode = 1;
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
