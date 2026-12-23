import { describe, expect, it, vi } from 'vitest';
import type { KeyValueStorage } from '../storage';
import { MAIN_SPACE, isSandboxSpace } from './bookingDoc';
import {
  FIREBASE_CONFIG_PATH,
  SANDBOX_STORAGE_KEY,
  chooseSpace,
  isEmulatorProject,
  loadFirebaseConfig,
  parseFirebaseConfig,
  renewSandbox,
  setSandboxEnabled,
} from './config';

const CONFIG = { projectId: 'demo-shop', apiKey: 'test-key', authDomain: 'demo-shop.firebaseapp.com' };
const NOW = Date.UTC(2026, 11, 19, 7, 50);
const DAY = 86_400_000;

function memoryStorage(): KeyValueStorage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  };
}

function respondWith(body: string, headers: Record<string, string>, status = 200) {
  return vi.fn(async () => new Response(body, { status, headers }));
}

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };

describe('parseFirebaseConfig', () => {
  it('รับเฉพาะค่าที่มีชื่อโปรเจกต์และ key ครบ และไม่เก็บช่องอื่น', () => {
    expect(parseFirebaseConfig({ ...CONFIG, storageBucket: 'x' })).toEqual(CONFIG);
    [null, 'x', {}, { projectId: 'a' }, { projectId: '', apiKey: 'k' }, { projectId: 'a', apiKey: 1 }].forEach((value) =>
      expect(parseFirebaseConfig(value)).toBeNull(),
    );
  });

  it('แยกโปรเจกต์ของตัวจำลองออกจากโปรเจกต์จริง', () => {
    expect(isEmulatorProject(CONFIG)).toBe(true);
    expect(isEmulatorProject({ ...CONFIG, projectId: 'shop-demo' })).toBe(false);
  });
});

describe('loadFirebaseConfig', () => {
  it('อ่านจากที่อยู่สงวนของ Firebase Hosting โดยไม่ใช้แคช', async () => {
    const fetchImpl = respondWith(JSON.stringify(CONFIG), JSON_HEADERS);
    expect(await loadFirebaseConfig(fetchImpl)).toEqual({ config: CONFIG, clockOffsetMs: 0 });
    expect(fetchImpl).toHaveBeenCalledWith(FIREBASE_CONFIG_PATH, expect.objectContaining({ cache: 'no-store' }));
  });

  it('คืน null เมื่อ host ไม่มีฐานข้อมูลให้: 404, หน้า index.html ที่ตอบแทน, JSON เสีย หรือต่อไม่ได้', async () => {
    const cases = [
      respondWith('not found', {}, 404),
      respondWith('<!doctype html>', { 'content-type': 'text/html' }),
      respondWith('{', JSON_HEADERS),
      respondWith('{}', JSON_HEADERS),
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    ];
    for (const fetchImpl of cases) expect(await loadFirebaseConfig(fetchImpl)).toBeNull();
  });

  it('เลิกรอเมื่อ host ไม่ตอบภายในเวลาที่กำหนด', async () => {
    const neverAnswers = (_input: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      });
    expect(await loadFirebaseConfig(neverAnswers, { timeoutMs: 10 })).toBeNull();
  });

  it('บอกว่านาฬิกาของเครื่องคลาดจาก server เท่าไร แต่ไม่สนส่วนต่างเล็กน้อย', async () => {
    const at = async (serverMs: number, extra: Record<string, string> = {}) =>
      (await loadFirebaseConfig(
        respondWith(JSON.stringify(CONFIG), { ...JSON_HEADERS, date: new Date(serverMs).toUTCString(), ...extra }),
        { nowMs: () => NOW },
      ))?.clockOffsetMs;
    expect(await at(NOW + 5_000)).toBe(0);
    expect(await at(NOW + 3 * 3_600_000)).toBe(3 * 3_600_000);
    expect(await at(NOW - 600_000)).toBe(-600_000);
    // คำตอบจากแคชบอกเวลาเก่า ใช้เทียบนาฬิกาไม่ได้
    expect(await at(NOW - 600_000, { age: '600' })).toBe(0);
  });
});

describe('เลือกพื้นที่ข้อมูล', () => {
  it('เปิดเว็บตามปกติ = ข้อมูลจริงของร้าน และไม่ทิ้งอะไรไว้ในเบราว์เซอร์', () => {
    const storage = memoryStorage();
    expect(chooseSpace(false, storage, NOW)).toEqual({ space: MAIN_SPACE, sandbox: false });
    expect(storage.getItem(SANDBOX_STORAGE_KEY)).toBeNull();
  });

  it('เปิดด้วยเวลาจำลอง = พื้นที่ทดลองของเบราว์เซอร์นี้ ใช้ชุดเดิมเมื่อเปิดซ้ำ และไม่ติดไปเมื่อเปิดตามปกติ', () => {
    const storage = memoryStorage();
    const first = chooseSpace(true, storage, NOW);
    expect(first.sandbox).toBe(true);
    expect(isSandboxSpace(first.space)).toBe(true);
    expect(chooseSpace(true, storage, NOW + 2 * DAY)).toEqual(first);
    expect(chooseSpace(false, storage, NOW)).toEqual({ space: MAIN_SPACE, sandbox: false });
  });

  it('เริ่มชุดใหม่ก่อนที่ฐานข้อมูลจะเริ่มลบชุดเดิม', () => {
    const storage = memoryStorage();
    const first = chooseSpace(true, storage, NOW);
    expect(chooseSpace(true, storage, NOW + 5 * DAY).space).not.toBe(first.space);
  });

  it('ผู้ใช้เปิดโหมดทดลองไว้เอง = อยู่ในโหมดนี้จนกว่าจะออก', () => {
    const storage = memoryStorage();
    setSandboxEnabled(storage, true, NOW);
    const choice = chooseSpace(false, storage, NOW);
    expect(choice.sandbox).toBe(true);
    expect(chooseSpace(false, storage, NOW + DAY)).toEqual(choice);

    const renewed = renewSandbox(storage, NOW);
    expect(renewed).not.toBe(choice.space);
    expect(chooseSpace(false, storage, NOW)).toEqual({ space: renewed, sandbox: true });

    setSandboxEnabled(storage, false, NOW);
    expect(chooseSpace(false, storage, NOW)).toEqual({ space: MAIN_SPACE, sandbox: false });
  });

  it('ค่าที่เก็บไว้เสียหรือที่เก็บถูกปิดกั้น ไม่ทำให้เปิดข้อมูลผิดพื้นที่', () => {
    const storage = memoryStorage();
    storage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify({ id: 'main', createdAt: NOW, enabled: true }));
    expect(chooseSpace(false, storage, NOW)).toEqual({ space: MAIN_SPACE, sandbox: false });
    expect(isSandboxSpace(chooseSpace(true, null, NOW).space)).toBe(true);
  });
});
