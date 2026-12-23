/**
 * สร้าง firebase.emulator.json สำหรับเปิดเว็บกับตัวจำลองของ Firebase ในเครื่องหรือใน CI
 *
 * ทุกอย่างเหมือน firebase.json ที่ใช้ขึ้นระบบจริง ต่างกันข้อเดียว: หน้าเว็บต้องคุยกับตัวจำลองของ Firestore
 * และ Authentication ที่ 127.0.0.1 ซึ่ง CSP ของเว็บจริงไม่อนุญาต จึงเติมที่อยู่สองตัวนี้ใน connect-src
 *
 * ใช้งาน: node scripts/emulator-config.mjs
 *        npx firebase-tools emulators:start --config firebase.emulator.json --project demo-ss4-bond
 */
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const config = JSON.parse(readFileSync(new URL('firebase.json', root), 'utf8'));
const { auth, firestore } = config.emulators;
const emulatorOrigins = [auth, firestore].map(({ host, port }) => `http://${host}:${port}`).join(' ');

let patched = 0;
for (const { headers } of config.hosting.headers) {
  for (const header of headers) {
    if (header.key !== 'Content-Security-Policy') continue;
    header.value = header.value.replace(/connect-src [^;]+/, (directive) => `${directive} ${emulatorOrigins}`);
    if (header.value.includes(emulatorOrigins)) patched += 1;
  }
}
if (patched !== 1) throw new Error(`ต้องพบ connect-src ใน firebase.json หนึ่งที่ แต่พบ ${patched}`);

writeFileSync(new URL('firebase.emulator.json', root), `${JSON.stringify(config, null, 2)}\n`);
console.log(`firebase.emulator.json: CSP อนุญาต ${emulatorOrigins}`);
