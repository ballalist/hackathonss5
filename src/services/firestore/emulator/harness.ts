import { type FirebaseApp, deleteApp, initializeApp } from 'firebase/app';
import { type Firestore, connectFirestoreEmulator, getFirestore, setLogLevel, terminate } from 'firebase/firestore';
import { rooms } from '../../../data/rooms';
import { createSeedBookings } from '../../../data/seedBookings';
import { staffMembers } from '../../../data/staff';
import { demoStaffAccounts } from '../../../data/staffAccounts';
import type { BookingRequestInput } from '../../../domain/bookingValidation';
import { businessRules, findOpenDate } from '../../../domain/businessRules';
import { addDays, parseTime, toShopDateTime } from '../../../domain/time';
import type { Booking, IsoDate } from '../../../domain/types';
import type { DemoFlag } from '../../apiError';
import { StaffAuth } from '../../staffAuth';
import { MAIN_SPACE, createSandboxSpace, isSandboxSpace } from '../bookingDoc';
import { FirestoreBookingGateway, type FirestoreGatewayOptions } from '../firestoreGateway';
import { FirestoreStaffSessions } from '../staffSessions';

/**
 * ของใช้ร่วมกันของชุดทดสอบที่ต่อกับตัวจำลอง Cloud Firestore (รันด้วย npm run test:emulator)
 * ใช้ตัวเชื่อมและกติกาตัวจริงทั้งหมด ต่างจากเว็บข้อเดียวคือกำหนด uid ของผู้ใช้ได้เองโดยไม่ผ่าน Firebase Authentication
 */
const PROJECT_ID = 'demo-ss4-bond';
const EMULATOR = { host: '127.0.0.1', port: 8080 };

setLogLevel('silent');

let connections: { app: FirebaseApp; db: Firestore }[] = [];
let connectionCount = 0;

function connect(options: Parameters<typeof connectFirestoreEmulator>[3], port = EMULATOR.port): Firestore {
  connectionCount += 1;
  const app = initializeApp({ projectId: PROJECT_ID, apiKey: 'fake-api-key' }, `connection-${connectionCount}`);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, EMULATOR.host, port, options);
  connections.push({ app, db });
  return db;
}

/** ผู้ที่เปิดเว็บและได้ uid แบบไม่ระบุตัวตนแล้ว */
export function connectAs(uid: string): Firestore {
  return connect({ mockUserToken: { sub: uid } });
}

/** โปรแกรมที่ยิงฐานข้อมูลตรง ๆ โดยไม่มี uid */
export function connectWithoutUser(): Firestore {
  return connect({});
}

/** ผู้ดูแลโปรเจกต์ ไม่ผ่านกติกา ใช้ดูหรือจัดสภาพข้อมูลจริงในฐานข้อมูลเท่านั้น */
export function connectAsAdmin(): Firestore {
  return connect({ mockUserToken: 'owner' });
}

/** port ที่ไม่มีใครฟัง: สภาพเดียวกับฐานข้อมูลที่ต่อไม่ได้ */
export function connectToNothing(uid: string): Firestore {
  return connect({ mockUserToken: { sub: uid } }, 9);
}

export async function clearDatabase(): Promise<void> {
  const url = `http://${EMULATOR.host}:${EMULATOR.port}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
  const response = await fetch(url, { method: 'DELETE' });
  if (!response.ok) throw new Error(`ล้างตัวจำลอง Firestore ไม่สำเร็จ: HTTP ${response.status}`);
}

interface CoverageNode {
  values?: { count?: number }[];
  children?: CoverageNode[];
}

function countEvaluations(node: CoverageNode): number {
  const own = (node.values ?? []).reduce((sum, value) => sum + Number(value.count ?? 0), 0);
  return (node.children ?? []).reduce((sum, child) => sum + countEvaluations(child), own);
}

/** จำนวน expression ของกติกาที่ตัวจำลองประเมินไปแล้วทั้งหมด (รายงาน coverage ของ Firebase) */
export async function evaluatedExpressions(): Promise<number> {
  const response = await fetch(`http://${EMULATOR.host}:${EMULATOR.port}/emulator/v1/projects/${PROJECT_ID}:ruleCoverage`);
  if (!response.ok) throw new Error(`อ่านรายงาน coverage ของกติกาไม่สำเร็จ: HTTP ${response.status}`);
  const { report } = (await response.json()) as { report?: CoverageNode[] };
  return (report ?? []).reduce((sum, node) => sum + countEvaluations(node), 0);
}

let openShops: Shop[] = [];

export async function closeConnections(): Promise<void> {
  openShops.forEach((shop) => shop.gateway.close());
  openShops = [];
  const closing = connections;
  connections = [];
  await Promise.all(closing.map(async ({ app, db }) => {
    await terminate(db);
    await deleteApp(app);
  }));
}

export interface Shop {
  uid: string;
  db: Firestore;
  gateway: FirestoreBookingGateway;
  staffAuth: StaffAuth;
  /** ตัวช่วยสาธิตที่จะทำงานในคำขอถัดไป */
  demoFlags: Set<DemoFlag>;
  bookings: () => Booking[];
  find: (code: string) => Booking | undefined;
  signIn: (staffId: string) => Promise<void>;
}

type ShopOptions = Partial<Pick<FirestoreGatewayOptions, 'space' | 'clock' | 'random' | 'loadTimeoutMs' | 'db'>>;

/** เบราว์เซอร์หนึ่งเครื่องที่เปิดเว็บอยู่ ต่อกันเหมือนใน state/dataSource.ts */
export function openShop(uid: string, options: ShopOptions = {}): Shop {
  const db = options.db ?? connectAs(uid);
  const space = options.space ?? MAIN_SPACE;
  const clock = options.clock ?? Date.now;
  const demoFlags = new Set<DemoFlag>();
  const staffSessions = new FirestoreStaffSessions(db, uid);
  const staffAuth = new StaffAuth({
    accounts: demoStaffAccounts,
    staff: staffMembers,
    storage: null,
    remote: async () => staffSessions,
  });
  const gateway = new FirestoreBookingGateway({
    ...options,
    db,
    uid,
    space,
    clock,
    rooms,
    staff: staffMembers,
    rules: businessRules,
    signedInStaffId: staffAuth.currentStaffId,
    subscribeStaff: staffAuth.subscribe,
    isStaffSessionOpen: (staffId) => staffSessions.isOpen(staffId),
    onStaffSessionLost: () => staffAuth.expire(),
    ...(isSandboxSpace(space)
      ? {
          demo: { consume: (flag: DemoFlag) => demoFlags.delete(flag) },
          createSeed: () => createSeedBookings(clock(), businessRules, rooms),
          renewSpace: createSandboxSpace,
        }
      : {}),
  });
  gateway.start();

  const shop: Shop = {
    uid,
    db,
    gateway,
    staffAuth,
    demoFlags,
    bookings: () => gateway.getView().bookings,
    find: (code) => gateway.getView().bookings.find((booking) => booking.id === code),
    signIn: async (staffId) => {
      const account = demoStaffAccounts.find((candidate) => candidate.staffId === staffId);
      if (!account) throw new Error(`ไม่มีบัญชีของ ${staffId}`);
      await staffAuth.signIn(account.username, account.password);
      await untilReady(shop);
    },
  };
  openShops.push(shop);
  return shop;
}

/** รอจนเงื่อนไขเป็นจริงทุกครั้งที่หน้าจอได้ข้อมูลใหม่ */
export function until(shop: Shop, condition: () => boolean, what: string, timeoutMs = 10_000): Promise<void> {
  if (condition()) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const finish = (error?: Error) => {
      clearTimeout(timer);
      stop();
      if (error) reject(error);
      else resolve();
    };
    const timer = setTimeout(
      () => finish(new Error(`รอไม่ไหว: ${what} · หน้าจอตอนนี้: ${JSON.stringify(shop.gateway.getView()).slice(0, 600)}`)),
      timeoutMs,
    );
    const stop = shop.gateway.subscribe(() => {
      if (condition()) finish();
    });
  });
}

export async function untilReady(shop: Shop): Promise<void> {
  await until(shop, () => shop.gateway.getView().loadState !== 'loading', 'โหลดข้อมูลชุดแรก');
  const { loadState, loadError } = shop.gateway.getView();
  if (loadState !== 'ready') throw new Error(`โหลดไม่สำเร็จ: ${loadError}`);
}

/** วันเปิดร้านวันแรกตั้งแต่อีกกี่วันข้างหน้าของเวลาจริง (ข้อมูลจริงของร้านใช้เวลาจำลองไม่ได้) */
export function openDateFromNow(days: number): IsoDate {
  return findOpenDate(addDays(toShopDateTime(Date.now()).date, days), businessRules);
}

export function minuteOf(time: string): number {
  const minute = parseTime(time);
  if (minute === null) throw new Error(`เวลาไม่ถูกต้อง: ${time}`);
  return minute;
}

interface RequestSpec {
  roomId?: string;
  date?: IsoDate;
  start?: string;
  durationMinutes?: number;
  phone?: string;
  channel?: BookingRequestInput['channel'];
}

export function bookingRequest({
  roomId = 'tab',
  date = openDateFromNow(3),
  start = '10:00',
  durationMinutes = 60,
  phone = '080 000 0001',
  channel = 'web',
}: RequestSpec = {}): BookingRequestInput {
  return {
    roomId,
    selection: { date, startMinute: minuteOf(start), durationMinutes },
    attendeeCount: 2,
    customer: { name: 'คุณทดสอบ', phone, lineName: '' },
    note: '',
    channel,
  };
}
