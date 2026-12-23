import { useSyncExternalStore } from 'react';
import { rooms } from '../data/rooms';
import { createSeedBookings } from '../data/seedBookings';
import { staffMembers } from '../data/staff';
import { businessRules } from '../domain/businessRules';
import type { ShopDateTime } from '../domain/types';
import { ApiError } from '../services/apiError';
import { DeferredBookingGateway, LocalBookingGateway } from '../services/bookingGateway';
import { BOOKINGS_STORAGE_KEY } from '../services/bookingRepository';
import { chooseSpace, loadFirebaseConfig, renewSandbox, setSandboxEnabled } from '../services/firestore/config';
import type { StaffSessionRemote } from '../services/staffAuth';
import { DEMO_NOW_PARAM, demoControls, formatDemoNow } from './demoControls';
import { bookingApi, browserStorage, setStaffRemote, staffAuth } from './services';

/**
 * ที่เก็บรายการจองของเว็บนี้
 * - firestore: Cloud Firestore ของโปรเจกต์ Firebase ที่ให้บริการเว็บ ทุกอุปกรณ์เห็นข้อมูลชุดเดียวกัน (เว็บจริง)
 * - local: localStorage ของเบราว์เซอร์นี้ ใช้เมื่อ build โดยไม่ได้ตั้ง APP_DATABASE (พัฒนาในเครื่อง, Claude Artifact)
 */
export type DataMode = 'pending' | 'local' | 'firestore';

export interface DataSourceInfo {
  mode: DataMode;
  /** โหมดฐานข้อมูลเท่านั้น: true = ข้อมูลทดลองของเบราว์เซอร์นี้ แยกจากการจองจริงของร้าน */
  sandbox: boolean;
}

let info: DataSourceInfo = { mode: 'pending', sandbox: false };
const listeners = new Set<() => void>();

function setInfo(next: DataSourceInfo): void {
  info = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useDataSource(): DataSourceInfo {
  return useSyncExternalStore(subscribe, () => info);
}

/** ประตูข้อมูลที่ทั้งแอปใช้ พร้อมให้เรียกตั้งแต่เปิดหน้า แม้ยังเลือกแหล่งข้อมูลไม่เสร็จ */
export const bookingGateway = new DeferredBookingGateway();

const CONNECT_FAILED = 'เชื่อมต่อฐานข้อมูลการจองไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วลองโหลดอีกครั้ง';

async function connect(): Promise<StaffSessionRemote | null> {
  if (!__USES_FIRESTORE__) {
    const gateway = new LocalBookingGateway(bookingApi);
    bookingGateway.resolve(gateway);
    setInfo({ mode: 'local', sandbox: false });
    void gateway.reload();
    return null;
  }

  // เชื่อมต่อฐานข้อมูลไม่ได้ต้องแจ้งผู้ใช้ ไม่สลับไปเก็บในเบราว์เซอร์เงียบ ๆ เพราะลูกค้าจะเข้าใจว่าคำขอจองไปถึงร้านแล้ว
  const loaded = await loadFirebaseConfig((input, init) => fetch(input, init));
  if (!loaded) throw new Error('อ่านค่าของโปรเจกต์ Firebase จาก host ไม่ได้');
  demoControls.setClockOffset(loaded.clockOffsetMs);
  const choice = chooseSpace(demoControls.getState().simulatedNow !== null, browserStorage);
  const { connectFirestore } = await import('../services/firestore/connect');
  const { gateway, staffSessions } = await connectFirestore(loaded.config, window.location.hostname, {
    space: choice.space,
    rooms,
    staff: staffMembers,
    rules: businessRules,
    clock: demoControls.nowMs,
    realClock: demoControls.realNowMs,
    signedInStaffId: staffAuth.currentStaffId,
    subscribeStaff: staffAuth.subscribe,
    onStaffSessionLost: () => staffAuth.expire(),
    // เครื่องมือจำลองเหตุการณ์และข้อมูลตัวอย่างใช้ได้เฉพาะข้อมูลทดลอง
    ...(choice.sandbox
      ? {
          demo: demoControls,
          createSeed: () => createSeedBookings(demoControls.nowMs(), businessRules, rooms),
          renewSpace: () => renewSandbox(browserStorage),
        }
      : {}),
  });

  gateway.start();
  demoControls.subscribe(() => gateway.syncClock());
  bookingGateway.resolve(gateway);
  setInfo({ mode: 'firestore', sandbox: choice.sandbox });
  // เว็บรุ่นก่อนเก็บรายการจองทั้งชุดในเบราว์เซอร์ รุ่นนี้ไม่ใช้แล้ว จึงไม่ทิ้งชื่อกับเบอร์โทรค้างไว้ในเครื่องของผู้ใช้
  browserStorage?.removeItem(BOOKINGS_STORAGE_KEY);
  return staffSessions;
}

/** เลือกแหล่งข้อมูลและเริ่มโหลด เรียกครั้งเดียวตอนเปิดแอป (และอีกครั้งเมื่อผู้ใช้กดลองใหม่หลังเชื่อมต่อไม่สำเร็จ) */
export function startDataSource(): void {
  const attempt = connect().catch((error: unknown) => {
    console.error('[spacebar] เชื่อมต่อฐานข้อมูลไม่สำเร็จ', error);
    bookingGateway.fail(CONNECT_FAILED, startDataSource);
    throw new ApiError('network', CONNECT_FAILED);
  });
  // ผู้เรียกที่รอผลนี้ (การเข้าสู่ระบบของพนักงาน) รับ error เอง ตรงนี้กันไม่ให้ขึ้นเป็น error ที่ไม่มีผู้รับ
  attempt.catch(() => undefined);
  setStaffRemote(attempt);
}

/**
 * เปิดโหมดทดลอง: ข้อมูลตัวอย่างของเบราว์เซอร์นี้ ใช้เวลาจำลองและเครื่องมือทดสอบได้
 * ระบุเวลา = ใส่เวลาจำลองในที่อยู่หน้าเว็บ (โหมดทดลองอยู่เฉพาะแท็บนั้น)
 * ไม่ระบุ = จำไว้ในเบราว์เซอร์นี้จนกว่าจะกดออกจากโหมดทดลอง
 */
export function enterSandbox(simulatedNow?: ShopDateTime): void {
  if (!simulatedNow) {
    setSandboxEnabled(browserStorage, true);
    window.location.reload();
    return;
  }
  const url = new URL(window.location.href);
  url.searchParams.set(DEMO_NOW_PARAM, formatDemoNow(simulatedNow));
  window.location.assign(url.toString());
}

/** กลับไปใช้ข้อมูลจริงของร้าน พร้อมทิ้งเวลาจำลองในที่อยู่หน้าเว็บ เพราะเวลาจำลองใช้กับข้อมูลจริงไม่ได้ */
export function leaveSandbox(): void {
  setSandboxEnabled(browserStorage, false);
  const url = new URL(window.location.href);
  if (url.searchParams.has(DEMO_NOW_PARAM)) {
    url.searchParams.delete(DEMO_NOW_PARAM);
    window.location.assign(url.toString());
  } else {
    window.location.reload();
  }
}
