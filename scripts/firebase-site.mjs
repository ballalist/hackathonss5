/**
 * ข้อมูลของฐานข้อมูลที่เว็บหนึ่งใช้ สำหรับชุดตรวจหลังขึ้นระบบและชุดทดสอบหน้าจอ
 *
 * Firebase Hosting บอกโปรเจกต์ของเว็บที่ /__/firebase/init.json หน้าเว็บอ่านที่เดียวกันนี้ตอนเปิด
 * (src/services/firestore/config.ts) ตัวตรวจจึงรู้เองว่าต้องถามฐานข้อมูลไหน ไม่ต้องตั้งค่าเพิ่ม
 */
import { readFileSync } from 'node:fs';

const REQUEST_TIMEOUT_MS = 15_000;
const { emulators } = JSON.parse(readFileSync(new URL('../firebase.json', import.meta.url), 'utf8'));

/** โปรเจกต์ที่ชื่อขึ้นต้นด้วย demo- มีแต่ตัวจำลองในเครื่อง (กติกาของ Firebase CLI) */
const isEmulatorProject = (projectId) => projectId.startsWith('demo-');

/** ที่อยู่ REST ของเอกสารในฐานข้อมูล ใช้ถามแบบไม่เข้าสู่ระบบ คำตอบจึงผ่านกติกาความปลอดภัยเหมือนผู้ใช้ทั่วไป */
export function databaseOf(projectId) {
  const isEmulator = isEmulatorProject(projectId);
  const { host, port } = emulators.firestore;
  const origin = isEmulator ? `http://${host}:${port}` : 'https://firestore.googleapis.com';
  return { projectId, isEmulator, documentsUrl: `${origin}/v1/projects/${projectId}/databases/(default)/documents` };
}

/** ฐานข้อมูลของเว็บนี้ หรือ null เมื่อ host ไม่ได้บอกโปรเจกต์ (เว็บจึงเก็บข้อมูลในเบราว์เซอร์) */
export async function readSiteDatabase(baseUrl) {
  const response = await fetch(new URL('/__/firebase/init.json', baseUrl), {
    redirect: 'manual',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const isJson = (response.headers.get('content-type') ?? '').includes('json');
  if (response.status !== 200 || !isJson) return null;
  const { projectId, apiKey } = await response.json();
  return projectId && apiKey ? databaseOf(projectId) : null;
}
