import { type KeyValueStorage, readJson, writeJson } from '../storage';
import { MAIN_SPACE, SANDBOX_LIFETIME_MS, createSandboxSpace, isSandboxSpace } from './bookingDoc';

/**
 * ค่าที่เว็บใช้ต่อกับโปรเจกต์ Firebase อ่านตอนเปิดหน้าจากที่อยู่สงวนของ Firebase Hosting
 * จึงไม่มีค่านี้ในโค้ดหรือใน repo และเว็บชุดเดียวกันต่อกับโปรเจกต์ของ host ที่ให้บริการอยู่เอง
 */
export interface FirebaseWebConfig {
  projectId: string;
  apiKey: string;
  authDomain?: string;
}

export const FIREBASE_CONFIG_PATH = '/__/firebase/init.json';

/** โปรเจกต์ตัวอย่างของ Firebase CLI (ชื่อขึ้นต้นด้วย demo-) มีแต่ตัวจำลองในเครื่อง ไม่มีบริการจริง */
export function isEmulatorProject(config: FirebaseWebConfig): boolean {
  return config.projectId.startsWith('demo-');
}

export function parseFirebaseConfig(value: unknown): FirebaseWebConfig | null {
  if (typeof value !== 'object' || value === null) return null;
  const { projectId, apiKey, authDomain } = value as Record<string, unknown>;
  if (typeof projectId !== 'string' || projectId === '' || typeof apiKey !== 'string' || apiKey === '') return null;
  return { projectId, apiKey, ...(typeof authDomain === 'string' && authDomain ? { authDomain } : {}) };
}

export interface LoadedFirebaseConfig {
  config: FirebaseWebConfig;
  /** เวลาของ server ลบเวลาของเครื่องนี้ (มิลลิวินาที) หรือ 0 เมื่อนาฬิกาตรงกันหรืออ่านเวลาของ server ไม่ได้ */
  clockOffsetMs: number;
}

/** นาฬิกาที่คลาดไม่เกินเท่านี้ถือว่าตรง (header Date ละเอียดแค่วินาที และคำตอบใช้เวลาเดินทาง) */
const CLOCK_TOLERANCE_MS = 30_000;

/** เวลาของ server จาก header Date ใช้ได้เฉพาะคำตอบที่เพิ่งสร้าง คำตอบจากแคช (มี header Age) บอกเวลาเก่า */
function readClockOffset(headers: Headers, receivedAtMs: number): number {
  if (Number(headers.get('age') ?? 0) > 0) return 0;
  const offset = Date.parse(headers.get('date') ?? '') - receivedAtMs;
  return Number.isFinite(offset) && Math.abs(offset) > CLOCK_TOLERANCE_MS ? offset : 0;
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** อ่านค่าของโปรเจกต์ Firebase คืน null เมื่อ host นี้ไม่มีให้หรืออ่านไม่สำเร็จ (ผู้เรียกตัดสินว่าจะทำอย่างไรต่อ) */
export async function loadFirebaseConfig(
  fetchImpl: FetchLike,
  { timeoutMs = 6000, nowMs = Date.now }: { timeoutMs?: number; nowMs?: () => number } = {},
): Promise<LoadedFirebaseConfig | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(FIREBASE_CONFIG_PATH, {
      cache: 'no-store',
      credentials: 'omit',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    const receivedAtMs = nowMs();
    // host ที่ไม่มีไฟล์นี้มักตอบหน้า index.html กลับมาแทน (เว็บหน้าเดียว) จึงต้องดูชนิดของคำตอบด้วย
    if (!response.ok || !(response.headers.get('content-type') ?? '').includes('json')) return null;
    const config = parseFirebaseConfig(await response.json());
    return config && { config, clockOffsetMs: readClockOffset(response.headers, receivedAtMs) };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export const SANDBOX_STORAGE_KEY = 'spacebar.sandbox.v1';

interface StoredSandbox {
  id: string;
  createdAt: number;
  /** ผู้ใช้เปิดโหมดทดลองไว้เอง จึงยังอยู่ในโหมดนี้เมื่อเปิดหน้าครั้งถัดไป */
  enabled: boolean;
}

/** เลิกใช้พื้นที่ทดลองเดิมก่อนที่ฐานข้อมูลจะเริ่มลบเอกสารที่หมดอายุ (เอกสารถูกลบไม่พร้อมกัน ข้อมูลจึงจะเหลือไม่ครบชุด) */
const SANDBOX_REUSE_MS = SANDBOX_LIFETIME_MS - 2 * 24 * 60 * 60 * 1000;

function readStoredSandbox(storage: KeyValueStorage | null): StoredSandbox | null {
  const stored = readJson(storage, SANDBOX_STORAGE_KEY);
  if (typeof stored !== 'object' || stored === null) return null;
  const { id, createdAt, enabled } = stored as Partial<StoredSandbox>;
  if (typeof id !== 'string' || !isSandboxSpace(id) || typeof createdAt !== 'number') return null;
  return { id, createdAt, enabled: enabled === true };
}

export interface SpaceChoice {
  /** ชื่อพื้นที่ข้อมูลใน Firestore: ข้อมูลจริงของร้าน หรือพื้นที่ทดลองของเบราว์เซอร์นี้ */
  space: string;
  sandbox: boolean;
}

/** เริ่มชุดข้อมูลทดลองใหม่ ชุดเดิมถูกทิ้งไว้ให้ฐานข้อมูลลบเองเมื่อหมดอายุ */
export function renewSandbox(storage: KeyValueStorage | null, nowMs = Date.now()): string {
  const id = createSandboxSpace();
  const enabled = readStoredSandbox(storage)?.enabled ?? false;
  writeJson(storage, SANDBOX_STORAGE_KEY, { id, createdAt: nowMs, enabled } satisfies StoredSandbox);
  return id;
}

/**
 * เลือกพื้นที่ข้อมูลของหน้านี้: ปกติคือข้อมูลจริงของร้าน
 * เปิดด้วยเวลาจำลอง (?demoNow=...) หรือผู้ใช้เปิดโหมดทดลองไว้ = พื้นที่ทดลองของเบราว์เซอร์นี้
 * เพราะเวลาจำลองและข้อมูลตัวอย่างต้องไม่ปนกับการจองจริง
 */
export function chooseSpace(
  simulatedClock: boolean,
  storage: KeyValueStorage | null,
  nowMs = Date.now(),
): SpaceChoice {
  const stored = readStoredSandbox(storage);
  if (!simulatedClock && !stored?.enabled) return { space: MAIN_SPACE, sandbox: false };
  const reusable = stored !== null && nowMs - stored.createdAt < SANDBOX_REUSE_MS;
  return { space: reusable ? stored.id : renewSandbox(storage, nowMs), sandbox: true };
}

/** เปิดหรือปิดโหมดทดลองสำหรับการเปิดหน้าครั้งถัดไป (ชุดข้อมูลทดลองเดิมยังอยู่) */
export function setSandboxEnabled(storage: KeyValueStorage | null, enabled: boolean, nowMs = Date.now()): void {
  const stored = readStoredSandbox(storage) ?? { id: createSandboxSpace(), createdAt: nowMs };
  writeJson(storage, SANDBOX_STORAGE_KEY, { ...stored, enabled } satisfies StoredSandbox);
}
