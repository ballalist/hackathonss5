/** ส่วนที่ใช้จาก Web Storage แยกเป็น interface เพื่อให้ทดสอบด้วยหน่วยความจำได้ */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** คืนที่เก็บเมื่อใช้ได้จริง บางสภาพแวดล้อม (เช่น iframe ที่จำกัดสิทธิ์) จะโยน error ตั้งแต่ตอนอ่านชื่อ */
function probeStorage(pick: () => Storage): KeyValueStorage | null {
  try {
    const storage = pick();
    const probeKey = 'spacebar.storage-probe';
    storage.setItem(probeKey, '1');
    storage.removeItem(probeKey);
    return storage;
  } catch {
    return null;
  }
}

/** localStorage: อยู่จนกว่าจะล้าง ใช้เก็บรายการจองของต้นแบบ */
export function getBrowserStorage(): KeyValueStorage | null {
  return probeStorage(() => window.localStorage);
}

/** sessionStorage: อยู่ถึงแค่ปิดแท็บ ใช้เก็บสถานะเข้าสู่ระบบ เพื่อไม่ให้ค้างบนเครื่องที่ใช้ร่วมกันหน้าร้าน */
export function getBrowserSessionStorage(): KeyValueStorage | null {
  return probeStorage(() => window.sessionStorage);
}

export class MemoryStorage implements KeyValueStorage {
  private readonly items = new Map<string, string>();

  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }

  removeItem(key: string): void {
    this.items.delete(key);
  }
}

export function readJson(storage: KeyValueStorage | null, key: string): unknown {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

export function writeJson(storage: KeyValueStorage | null, key: string, value: unknown): void {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // พื้นที่เต็มหรือถูกปิดกั้น: แอปยังทำงานต่อด้วยข้อมูลในหน่วยความจำ
  }
}
