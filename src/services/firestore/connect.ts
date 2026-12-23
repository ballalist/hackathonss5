import { initializeApp } from 'firebase/app';
import {
  type Auth,
  browserLocalPersistence,
  connectAuthEmulator,
  indexedDBLocalPersistence,
  inMemoryPersistence,
  initializeAuth,
  signInAnonymously,
} from 'firebase/auth';
import { type Firestore, connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { type FirebaseWebConfig, isEmulatorProject } from './config';
import { FirestoreBookingGateway, type FirestoreGatewayOptions } from './firestoreGateway';
import { FirestoreStaffSessions } from './staffSessions';

/** port ของตัวจำลองในเครื่อง ตรงกับ emulators ใน firebase.json */
export const EMULATOR_PORTS = { auth: 9099, firestore: 8080 };

export interface FirestoreConnection {
  gateway: FirestoreBookingGateway;
  staffSessions: FirestoreStaffSessions;
}

let services: { auth: Auth; db: Firestore } | null = null;

function initialize(config: FirebaseWebConfig, emulatorHost: string): { auth: Auth; db: Firestore } {
  const app = initializeApp(config);
  // เลือกที่เก็บสถานะเองและไม่โหลดส่วน popup/redirect: เว็บนี้ใช้แค่การเข้าสู่ระบบแบบไม่ระบุตัวตน
  const auth = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence],
  });
  const db = getFirestore(app);

  if (isEmulatorProject(config)) {
    connectAuthEmulator(auth, `http://${emulatorHost}:${EMULATOR_PORTS.auth}`, { disableWarnings: true });
    connectFirestoreEmulator(db, emulatorHost, EMULATOR_PORTS.firestore);
  }

  return { auth, db };
}

/**
 * ต่อเว็บนี้กับ Cloud Firestore ของโปรเจกต์ Firebase ที่ให้บริการเว็บอยู่
 *
 * ไฟล์นี้กับ SDK ของ Firebase ถูกโหลดแยกเฉพาะเมื่อ host มีค่าของโปรเจกต์ให้ (ดู state/dataSource.ts)
 * ผู้เปิดเว็บทุกคนเข้าสู่ระบบแบบไม่ระบุตัวตนโดยอัตโนมัติ เพื่อให้ฐานข้อมูลรู้ว่ารายการไหนเป็นของเบราว์เซอร์ไหน
 * ลูกค้าจึงไม่ต้องสมัครสมาชิก และอ่านได้เฉพาะรายการของตัวเอง
 */
export async function connectFirestore(
  config: FirebaseWebConfig,
  emulatorHost: string,
  options: Omit<FirestoreGatewayOptions, 'db' | 'uid' | 'isStaffSessionOpen'>,
): Promise<FirestoreConnection> {
  // เก็บไว้ใช้ซ้ำเมื่อผู้ใช้กดลองเชื่อมต่อใหม่ เพราะ SDK ตั้งค่าได้ครั้งเดียวต่อหน้า
  services ??= initialize(config, emulatorHost);
  const { auth, db } = services;

  await auth.authStateReady();
  const user = auth.currentUser ?? (await signInAnonymously(auth)).user;

  const staffSessions = new FirestoreStaffSessions(db, user.uid, options.realClock);
  const gateway = new FirestoreBookingGateway({
    ...options,
    db,
    uid: user.uid,
    isStaffSessionOpen: (staffId) => staffSessions.isOpen(staffId),
  });
  return { gateway, staffSessions };
}
