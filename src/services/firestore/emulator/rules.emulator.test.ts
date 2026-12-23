import {
  type DocumentData,
  type DocumentReference,
  type Firestore,
  Timestamp,
  type UpdateData,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import rulesText from '../../../../firestore.rules?raw';
import { rooms } from '../../../data/rooms';
import { demoStaffAccounts } from '../../../data/staffAccounts';
import { createBookingRecord } from '../../../domain/bookingFactory';
import { type BookingAction, BookingRuleError, applyBookingAction } from '../../../domain/bookingStatus';
import { businessRules, lastOpenBookableDate } from '../../../domain/businessRules';
import { addDays, fromShopDateTime, toShopDateTime, weekdayOf } from '../../../domain/time';
import type { Actor, Booking, BookingEvent, BookingEventType, IsoDate } from '../../../domain/types';
import { MAIN_SPACE, createSandboxSpace, lookupIdFor, staffKeyFor, toBookingDoc, toBookingUpdate } from '../bookingDoc';
import { firebaseErrorCode } from '../errors';
import { type SpaceRefs, expiryFields, spaceRefs } from '../refs';
import { cellGridFor, cellsFor } from '../roomDay';
import {
  clearDatabase,
  closeConnections,
  connectAs,
  connectAsAdmin,
  connectWithoutUser,
  evaluatedExpressions,
  minuteOf,
  openDateFromNow,
} from './harness';

/**
 * ทดสอบ firestore.rules ด้วยการเขียนฐานข้อมูลตรง ๆ แบบผู้ที่ไม่ใช้หน้าเว็บของเรา
 * แต่ละข้อเริ่มจากคำขอที่ถูกต้อง แล้วเปลี่ยนทีละอย่าง จึงรู้ว่าถูกปฏิเสธเพราะสิ่งที่เปลี่ยน
 */
const CUSTOMER: Actor = { kind: 'customer' };
const grid = cellGridFor(businessRules);

beforeEach(clearDatabase);
afterEach(closeConnections);

async function verdict(operation: Promise<unknown>): Promise<'allowed' | 'denied'> {
  try {
    await operation;
    return 'allowed';
  } catch (error) {
    if (firebaseErrorCode(error) === 'permission-denied') return 'denied';
    throw error;
  }
}

async function expectAllowed(operation: Promise<unknown>): Promise<void> {
  expect(await verdict(operation)).toBe('allowed');
}

async function expectDenied(operation: Promise<unknown>): Promise<void> {
  expect(await verdict(operation)).toBe('denied');
}

type Data = Record<string, unknown>;

interface CreateSpec {
  space?: string;
  uid?: string;
  actor?: Actor;
  code?: string;
  roomId?: string;
  date?: IsoDate;
  start?: string;
  durationMinutes?: number;
  createdAt?: number;
  confirmImmediately?: boolean;
  channel?: Booking['channel'];
  /** ช่องที่ตารางห้องว่างมีอยู่ก่อนแล้ว */
  takenBefore?: string[];
  /** ค่าที่ผู้โจมตีเปลี่ยนในเอกสารแต่ละฉบับ */
  booking?: Data;
  day?: Data;
  skip?: ('day' | 'code' | 'lookup')[];
}

let nextBid = 0;

/** ส่งการจองเป็นชุดเขียนเดียวแบบที่หน้าเว็บส่ง พร้อมค่าที่ถูกเปลี่ยน */
async function submit(db: Firestore, spec: CreateSpec = {}): Promise<{ bid: string; booking: Booking }> {
  const space = spec.space ?? MAIN_SPACE;
  const refs = spaceRefs(db, space);
  const room = rooms.find((candidate) => candidate.id === (spec.roomId ?? 'tab'));
  if (!room) throw new Error(`ไม่มีห้อง ${spec.roomId}`);
  const actor = spec.actor ?? CUSTOMER;
  const booking = createBookingRecord({
    id: spec.code ?? 'SB-TEST',
    draft: {
      roomId: room.id,
      selection: {
        date: spec.date ?? openDateFromNow(3),
        startMinute: minuteOf(spec.start ?? '10:00'),
        durationMinutes: spec.durationMinutes ?? 60,
      },
      attendeeCount: 2,
      customer: { name: 'คุณทดสอบ', phone: '0800000001', lineName: 'test' },
      note: '',
      channel: spec.channel ?? (actor.kind === 'customer' ? 'web' : 'line'),
    },
    room,
    rules: businessRules,
    actor,
    nowMs: spec.createdAt ?? Date.now(),
    confirmImmediately: spec.confirmImmediately ?? false,
    depositReceived: false,
  });
  nextBid += 1;
  const bid = `raw-${nextBid}`;
  const expiry = expiryFields(space, Date.now());
  const data: Data = {
    ...toBookingDoc(booking, { space, ownerUid: actor.kind === 'customer' ? (spec.uid ?? 'customer-a') : '' }),
    sAt: serverTimestamp(),
    ...expiry,
    ...spec.booking,
  };
  const skip = new Set(spec.skip);
  const batch = writeBatch(db);
  batch.set(refs.booking(bid), data);
  if (!skip.has('day')) {
    batch.set(refs.roomDay(booking.roomId, booking.date), {
      roomId: booking.roomId,
      date: booking.date,
      taken: [...(spec.takenBefore ?? []), ...cellsFor(booking, grid)],
      lastOp: 'claim',
      lastBid: bid,
      sAt: serverTimestamp(),
      ...expiry,
      ...spec.day,
    });
  }
  if (!skip.has('code')) batch.set(refs.code(data.code as string), { bid, ...expiry });
  if (!skip.has('lookup')) batch.set(refs.lookup(data.lookupId as string), { bid, ...expiry });
  await batch.commit();
  return { bid, booking };
}

function openStaffSession(db: Firestore, uid: string, staffId: string, overrides: Data = {}): Promise<void> {
  const account = demoStaffAccounts.find((candidate) => candidate.staffId === staffId);
  if (!account) throw new Error(`ไม่มีบัญชีของ ${staffId}`);
  return setDoc(doc(db, 'staffSessions', uid), {
    staffId,
    key: staffKeyFor(account.username, account.password),
    sAt: serverTimestamp(),
    expireAt: Timestamp.fromMillis(Date.now() + 12 * 3_600_000),
    ...overrides,
  });
}

describe('สร้างรายการจองโดยไม่ผ่านหน้าเว็บ', () => {
  it('คำขอที่ถูกต้องผ่าน ทุกห้อง ตั้งแต่ร้านเปิดจนร้านปิด และวันสุดท้ายที่จองล่วงหน้าได้', async () => {
    const db = connectAs('customer-a');
    for (const room of rooms) {
      for (const durationMinutes of [60, 90, 120, 210, 240]) {
        await clearDatabase();
        const start = durationMinutes === 240 ? '16:00' : '09:00';
        await expectAllowed(submit(db, { roomId: room.id, start, durationMinutes }));
      }
    }
    await clearDatabase();
    const lastDate = lastOpenBookableDate(toShopDateTime(Date.now()).date, businessRules);
    await expectAllowed(submit(db, { date: lastDate, start: '19:00' }));
  });

  const invalidBookings: [string, CreateSpec][] = [
    ['ตั้งราคาเอง', { booking: { totalPrice: 1, depositAmount: 1 } }],
    ['ตั้งมัดจำเป็นศูนย์', { booking: { depositAmount: 0 } }],
    ['ยืนยันให้ตัวเอง', { confirmImmediately: true }],
    ['เปลี่ยนเฉพาะสถานะเป็นยืนยันแล้ว', { booking: { status: 'confirmed' } }],
    ['บอกว่าจ่ายมัดจำแล้ว', { booking: { depositReceived: true } }],
    ['ไม่กันห้อง', { booking: { blocksAvailability: false } }],
    ['อ้างว่ามาจาก LINE', { channel: 'line' }],
    ['จองในชื่อผู้ใช้อื่น', { uid: 'customer-b' }],
    ['ไม่บอกว่าใครเป็นเจ้าของ', { booking: { ownerUid: '' } }],
    ['คนเกินความจุ', { booking: { attendeeCount: 5 } }],
    ['จำนวนคนเป็นศูนย์', { booking: { attendeeCount: 0 } }],
    ['จำนวนคนไม่ใช่จำนวนเต็ม', { booking: { attendeeCount: 1.5 } }],
    ['ห้องที่ไม่มีอยู่', { booking: { roomId: 'penthouse' } }],
    ['เบอร์โทรผิดรูปแบบ', { booking: { customer: { name: 'ก', phone: 'abc', lineName: '' } } }],
    ['ไม่มีชื่อผู้จอง', { booking: { customer: { name: '', phone: '0800000001', lineName: '' } } }],
    ['ชื่อยาวเกิน', { booking: { customer: { name: 'ก'.repeat(81), phone: '0800000001', lineName: '' } } }],
    ['แอบใส่ช่องเพิ่มในข้อมูลลูกค้า', { booking: { customer: { name: 'ก', phone: '0800000001', lineName: '', vip: true } } }],
    ['หมายเหตุยาวเกิน', { booking: { note: 'ก'.repeat(301) } }],
    ['แอบใส่ช่องเพิ่ม', { booking: { isVip: true } }],
    ['รหัสผิดรูปแบบ', { code: 'SB-0000' }],
    ['ทางเข้าของการค้นหาไม่ตรงกับรหัสและเบอร์โทร', { booking: { lookupId: lookupIdFor(MAIN_SPACE, 'SB-TEST', '0899999999') } }],
    ['เริ่มที่ฉบับอื่น', { booking: { revision: 2 } }],
    ['ใส่วันหมดอายุให้ข้อมูลจริง', { booking: { expireAt: Timestamp.fromMillis(Date.now() + 1000) } }],
    ['อ้างว่าเป็นข้อมูลตัวอย่าง', { booking: { seed: true, ownerUid: '' } }],
    ['ใช้เวลาของเครื่องแทนเวลาของฐานข้อมูล', { booking: { sAt: Timestamp.fromMillis(Date.now() - 60_000) } }],
    ['ย้อนเวลาที่สร้าง', { createdAt: Date.now() - 3_600_000 }],
    ['เวลาที่สร้างอยู่ในอนาคต', { createdAt: Date.now() + 3_600_000 }],
    ['เวลาเริ่มไม่ลงรอบ', { start: '10:15' }],
    ['เริ่มก่อนร้านเปิด', { start: '08:00' }],
    ['สิ้นสุดหลังร้านปิด', { start: '19:30' }],
    ['สั้นกว่าขั้นต่ำ', { durationMinutes: 30 }],
    ['ยาวกว่าที่จองได้', { durationMinutes: 270 }],
    ['วันที่ผ่านมาแล้ว', { date: addDays(toShopDateTime(Date.now()).date, -2) }],
    ['ล่วงหน้าเกินกำหนด', { date: openDateFromNow(businessRules.maxAdvanceDays + 1), start: '09:00' }],
    ['วันที่ไม่มีอยู่ในปฏิทิน', { date: `${openDateFromNow(3).slice(0, 8)}32` }],
    ['ประวัติบอกว่าพนักงานเป็นผู้สร้าง', {
      booking: { history: [{ at: Date.now(), actor: { kind: 'staff', staffId: 'staff-morning' }, type: 'created', detail: '' }] },
    }],
    ['ไม่กันช่องในตารางห้องว่าง', { skip: ['day'] }],
    ['ไม่จองรหัส', { skip: ['code'] }],
    ['ไม่สร้างทางเข้าของการค้นหา', { skip: ['lookup'] }],
    ['กันช่องไม่ครบ', { day: { taken: ['10:00'] } }],
    ['กันช่องเกิน', { day: { taken: ['10:00', '10:15', '10:30', '10:45', '11:00', '11:15'] } }],
    ['กันช่องให้รายการอื่น', { day: { lastBid: 'someone-else' } }],
    ['บันทึกตารางเป็นการคืนห้อง', { day: { lastOp: 'release' } }],
    ['บันทึกตารางเป็นข้อมูลตัวอย่าง', { day: { lastOp: 'seed', lastBid: '' } }],
  ];

  it.each(invalidBookings)('ไม่รับ: %s', async (_name, spec) => {
    const db = connectAs('customer-a');
    await expectDenied(submit(db, spec));
    await expectAllowed(submit(db));
  });

  it('ไม่รับวันหยุดประจำสัปดาห์และวันหยุดพิเศษ', async () => {
    const db = connectAs('customer-a');
    const today = toShopDateTime(Date.now()).date;
    const upcoming = Array.from({ length: 29 }, (_, index) => addDays(today, index + 1));
    const monday = upcoming.find((date) => weekdayOf(date) === 1);
    expect(monday).toBeDefined();
    await expectDenied(submit(db, { date: monday }));
    for (const { date } of businessRules.closedDates) {
      if (upcoming.includes(date)) await expectDenied(submit(db, { date }));
    }
  });

  it('ทุกวันในสัปดาห์จองได้ยกเว้นวันจันทร์ รวมถึงวันและเดือนที่ขึ้นต้นด้วยศูนย์', async () => {
    // พื้นที่ทดลองตั้งเวลาปัจจุบันเองได้ จึงเลือกวันที่ต้องการทดสอบได้
    const db = connectAs('tester');
    const bookedTheDayBefore = (date: IsoDate) =>
      submit(db, {
        space: createSandboxSpace(),
        uid: 'tester',
        date,
        createdAt: fromShopDateTime({ date: addDays(date, -1), minute: 600 }),
      });
    const week = Array.from({ length: 7 }, (_, index) => addDays('2026-09-07', index));
    for (const date of [...week, '2026-08-08', '2026-08-09']) {
      const expected = weekdayOf(date) === 1 ? 'denied' : 'allowed';
      expect([date, await verdict(bookedTheDayBefore(date))]).toEqual([date, expected]);
    }
  });

  it('ไม่มี uid สร้างไม่ได้', async () => {
    await expectDenied(submit(connectWithoutUser()));
  });

  it('รหัสที่มีผู้ใช้แล้วใช้ซ้ำไม่ได้', async () => {
    const db = connectAs('customer-a');
    await expectAllowed(submit(db));
    await expectDenied(submit(db, { roomId: 'shift' }));
    await expectAllowed(submit(db, { roomId: 'shift', code: 'SB-TST2' }));
  });

  it('จองทับโดยลบช่องของคนอื่นออก เขียนทับทั้งตาราง หรือใส่ช่องซ้ำ ไม่ได้', async () => {
    await submit(connectAs('customer-a'));
    const firstCells = ['10:00', '10:15', '10:30', '10:45', '11:00'];
    const attacker = connectAs('customer-b');
    const attack: CreateSpec = { uid: 'customer-b', code: 'SB-EVLL', start: '10:30' };
    await expectDenied(submit(attacker, attack));
    await expectDenied(submit(attacker, { ...attack, takenBefore: firstCells }));
    await expectDenied(submit(attacker, { ...attack, start: '13:00' }));
    await expectAllowed(submit(attacker, { ...attack, start: '13:00', takenBefore: firstCells }));
  });
});

describe('อ่านข้อมูล', () => {
  let bid: string;

  beforeEach(async () => {
    ({ bid } = await submit(connectAs('customer-a')));
  });

  it('เจ้าของรายการอ่านได้ คนอื่นและผู้ที่ไม่มี uid อ่านไม่ได้', async () => {
    const readBy = (db: Firestore) => getDoc(spaceRefs(db, MAIN_SPACE).booking(bid));
    await expectAllowed(readBy(connectAs('customer-a')));
    await expectDenied(readBy(connectAs('customer-b')));
    await expectDenied(readBy(connectWithoutUser()));
  });

  it('ไล่ดูรายการทั้งหมด หรือรายการของคนอื่น ไม่ได้', async () => {
    const { bookings } = spaceRefs(connectAs('customer-b'), MAIN_SPACE);
    await expectDenied(getDocs(bookings));
    await expectDenied(getDocs(query(bookings, where('ownerUid', '==', 'customer-a'))));
    await expectAllowed(getDocs(query(bookings, where('ownerUid', '==', 'customer-b'))));
  });

  it('ตารางห้องว่างอ่านได้เมื่อมี uid และไม่มีข้อมูลของผู้จอง', async () => {
    const visitor = spaceRefs(connectAs('customer-b'), MAIN_SPACE);
    const snapshot = await getDocs(visitor.roomDays);
    expect(Object.keys(snapshot.docs[0].data()).sort()).toEqual(['date', 'lastBid', 'lastOp', 'roomId', 'sAt', 'taken']);
    await expectDenied(getDocs(spaceRefs(connectWithoutUser(), MAIN_SPACE).roomDays));
  });

  it('ถามว่ารหัสไหนมีอยู่ หรือขอรายชื่อทางเข้าของการค้นหา ไม่ได้', async () => {
    const db = connectAs('customer-b');
    const refs = spaceRefs(db, MAIN_SPACE);
    await expectDenied(getDoc(refs.code('SB-TEST')));
    await expectDenied(getDocs(refs.lookup('x').parent));
    const unknown = await getDoc(refs.lookup(lookupIdFor(MAIN_SPACE, 'SB-TEST', '0899999999')));
    expect(unknown.exists()).toBe(false);
  });

  it('ขอสิทธิ์อ่านรายการโดยไม่มีทางเข้าที่ถูกต้อง หรือขอให้คนอื่น ไม่ได้', async () => {
    const db = connectAs('customer-b');
    const refs = spaceRefs(db, MAIN_SPACE);
    const lookupId = lookupIdFor(MAIN_SPACE, 'SB-TEST', '0800000001');
    const grant = { uid: 'customer-b', bid, lookupId, sAt: serverTimestamp() };
    await expectDenied(setDoc(refs.grant('customer-b', bid), { ...grant, lookupId: 'guess' }));
    await expectDenied(setDoc(refs.grant('customer-c', bid), { ...grant, uid: 'customer-c' }));
    await expectDenied(setDoc(refs.grant('customer-b', 'other'), { ...grant, bid: 'other' }));
    await expectAllowed(setDoc(refs.grant('customer-b', bid), grant));
    await expectAllowed(getDoc(refs.booking(bid)));
    await expectDenied(getDoc(spaceRefs(connectAs('customer-c'), MAIN_SPACE).grant('customer-b', bid)));
  });

  it('พื้นที่ข้อมูลชื่ออื่นใช้ไม่ได้', async () => {
    const db = connectAs('customer-a');
    await expectDenied(getDocs(spaceRefs(db, 'other').roomDays));
    await expectDenied(submit(db, { space: 'other', code: 'SB-TST2' }));
    await expectDenied(setDoc(doc(db, 'anything', 'x'), { a: 1 }));
    await expectDenied(setDoc(doc(db, 'spaces', MAIN_SPACE), { sAt: serverTimestamp() }));
  });
});

describe('แก้รายการโดยไม่ผ่านหน้าเว็บ', () => {
  let bid: string;
  let booking: Booking;
  let db: Firestore;
  let refs: SpaceRefs;

  beforeEach(async () => {
    db = connectAs('customer-a');
    refs = spaceRefs(db, MAIN_SPACE);
    ({ bid, booking } = await submit(db));
  });

  function cancelled(overrides: Data = {}): Data {
    const next = applyBookingAction(booking, { type: 'cancel', reason: '' }, CUSTOMER, Date.now(), businessRules);
    return { ...toBookingUpdate(next), sAt: serverTimestamp(), ...overrides };
  }

  function releasedDay(overrides: Data = {}): Data {
    return {
      roomId: booking.roomId,
      date: booking.date,
      taken: [],
      lastOp: 'release',
      lastBid: bid,
      sAt: serverTimestamp(),
      ...overrides,
    };
  }

  function commitCancel(target: Firestore, update: Data, day: Data | null): Promise<void> {
    const targetRefs = spaceRefs(target, MAIN_SPACE);
    const batch = writeBatch(target);
    batch.update(targetRefs.booking(bid), update as UpdateData<DocumentData>);
    if (day) batch.set(targetRefs.roomDay(booking.roomId, booking.date), day);
    return batch.commit();
  }

  it('เจ้าของยกเลิกพร้อมคืนช่องได้ คนอื่นยกเลิกให้ไม่ได้', async () => {
    await expectDenied(commitCancel(connectAs('customer-b'), cancelled(), releasedDay()));
    await expectAllowed(commitCancel(db, cancelled(), releasedDay()));
  });

  it('ยกเลิกโดยไม่คืนช่อง หรือคืนช่องโดยไม่ยกเลิก ไม่ได้', async () => {
    await expectDenied(commitCancel(db, cancelled(), null));
    await expectDenied(setDoc(refs.roomDay(booking.roomId, booking.date), releasedDay()));
    await expectDenied(setDoc(refs.roomDay(booking.roomId, booking.date), releasedDay({ lastOp: 'seed', lastBid: '' })));
  });

  it('คืนช่องของคนอื่นพร้อมกับรายการของตัวเองไม่ได้', async () => {
    const other = connectAs('customer-b');
    const ownCells = cellsFor(booking, grid);
    await submit(other, { uid: 'customer-b', code: 'SB-TST2', start: '13:00', takenBefore: ownCells });
    await expectDenied(commitCancel(db, cancelled(), releasedDay()));
    await expectAllowed(commitCancel(db, cancelled(), releasedDay({ taken: ['13:00', '13:15', '13:30', '13:45', '14:00'] })));
  });

  const tampering: [string, () => Data][] = [
    ['เปลี่ยนราคา', () => ({ totalPrice: 0 })],
    ['เปลี่ยนเจ้าของ', () => ({ ownerUid: 'customer-b' })],
    ['เปลี่ยนเบอร์โทร', () => ({ customer: { name: 'ก', phone: '0899999999', lineName: '' } })],
    ['ข้ามเลขฉบับ', () => ({ revision: 3 })],
    ['ลบประวัติเดิม', () => ({ history: [cancelledEvent()] })],
    ['อ้างว่าพนักงานเป็นผู้ยกเลิก', () => ({
      history: [...booking.history, { ...cancelledEvent(), actor: { kind: 'staff', staffId: 'staff-morning' } }],
    })],
    ['ใส่เวลาย้อนหลัง', () => {
      const event = { ...cancelledEvent(), at: Date.now() - 3_600_000 };
      return { history: [...booking.history, event], updatedAt: event.at };
    }],
    ['ใส่ช่องแปลกปลอมในประวัติ', () => ({ history: [...booking.history, { ...cancelledEvent(), secret: 1 }] })],
    ['ใส่รายละเอียดยาวเกิน', () => ({ history: [...booking.history, { ...cancelledEvent(), detail: 'x'.repeat(401) }] })],
  ];

  function cancelledEvent(): BookingEvent {
    return { at: Date.now(), actor: CUSTOMER, type: 'cancelled', detail: '' };
  }

  it.each(tampering)('ยกเลิกพร้อมแอบแก้อย่างอื่นไม่ได้: %s', async (_name, change) => {
    const overrides = change();
    const events = overrides.history as BookingEvent[] | undefined;
    const base = cancelled({ history: [...booking.history, cancelledEvent()] });
    const at = events ? events[events.length - 1].at : (base.history as BookingEvent[])[1].at;
    await expectDenied(commitCancel(db, { ...base, updatedAt: at, ...overrides }, releasedDay()));
    // คำขอเดียวกันโดยไม่มีสิ่งที่แอบแก้ต้องผ่าน จึงแน่ใจว่าถูกปฏิเสธเพราะสิ่งนั้น
    await expectAllowed(commitCancel(db, cancelled(), releasedDay()));
  });

  it('ลูกค้ายืนยันรายการของตัวเองไม่ได้ และปลุกรายการที่ยกเลิกแล้วกลับมาไม่ได้', async () => {
    const event: BookingEvent = { at: Date.now(), actor: CUSTOMER, type: 'confirmed', detail: '' };
    await expectDenied(
      commitCancel(db, {
        status: 'confirmed',
        depositReceived: true,
        revision: 2,
        updatedAt: event.at,
        history: [...booking.history, event],
        sAt: serverTimestamp(),
      }, null),
    );
    await commitCancel(db, cancelled(), releasedDay());
    await expectDenied(
      commitCancel(db, {
        status: 'pending',
        blocksAvailability: true,
        revision: 3,
        updatedAt: event.at,
        history: [...booking.history, cancelledEvent(), event],
        sAt: serverTimestamp(),
      }, null),
    );
  });

  it('ลบเอกสารไม่ได้ แม้เป็นเจ้าของหรือพนักงาน', async () => {
    await openStaffSession(db, 'customer-a', 'owner-nan');
    const targets: DocumentReference[] = [
      refs.booking(bid),
      refs.roomDay(booking.roomId, booking.date),
      refs.code(booking.id),
      refs.lookup(lookupIdFor(MAIN_SPACE, booking.id, booking.customer.phone)),
    ];
    for (const target of targets) await expectDenied(deleteDoc(target));
  });
});

describe('สิทธิ์ของพนักงาน', () => {
  it('เปิดสิทธิ์ได้เฉพาะ uid ของตัวเอง ด้วยตัวพิสูจน์ที่ถูกต้อง และอายุไม่เกินหนึ่งวันทำงาน', async () => {
    const db = connectAs('front-desk');
    await expectDenied(openStaffSession(db, 'front-desk', 'staff-morning', { key: 'wrong' }));
    await expectDenied(openStaffSession(db, 'front-desk', 'staff-morning', { staffId: 'owner-nan' }));
    await expectDenied(openStaffSession(db, 'front-desk', 'staff-morning', { staffId: 'nobody' }));
    await expectDenied(openStaffSession(db, 'front-desk', 'staff-morning', { role: 'admin' }));
    await expectDenied(
      openStaffSession(db, 'front-desk', 'staff-morning', { expireAt: Timestamp.fromMillis(Date.now() + 30 * 86_400_000) }),
    );
    await expectDenied(openStaffSession(db, 'someone-else', 'staff-morning'));
    await expectAllowed(openStaffSession(db, 'front-desk', 'staff-morning'));
    await expectDenied(getDoc(doc(connectAs('customer-a'), 'staffSessions', 'front-desk')));
  });

  it('อ่านทุกรายการได้ระหว่างสิทธิ์ยังไม่หมดอายุเท่านั้น', async () => {
    await submit(connectAs('customer-a'));
    const db = connectAs('front-desk');
    const { bookings } = spaceRefs(db, MAIN_SPACE);
    const listRecent = () => getDocs(query(bookings, where('date', '>=', '2026-01-01')));
    await expectDenied(listRecent());
    await openStaffSession(db, 'front-desk', 'staff-morning');
    await expectAllowed(listRecent());
    await setDoc(doc(connectAsAdmin(), 'staffSessions', 'front-desk'), {
      staffId: 'staff-morning',
      expireAt: Timestamp.fromMillis(Date.now() - 1000),
    });
    await expectDenied(listRecent());
  });

  it('บันทึกการจองได้เฉพาะช่องทาง LINE หรือหน้าร้าน ในชื่อของตัวเอง', async () => {
    const db = connectAs('front-desk');
    const morning: Actor = { kind: 'staff', staffId: 'staff-morning' };
    await expectDenied(submit(db, { actor: morning }));
    await openStaffSession(db, 'front-desk', 'staff-morning');
    await expectDenied(submit(db, { actor: { kind: 'staff', staffId: 'owner-nan' } }));
    await expectDenied(submit(db, { actor: morning, channel: 'web' }));
    await expectAllowed(submit(db, { actor: morning, confirmImmediately: true }));
    await expectAllowed(submit(db, { actor: morning, channel: 'walk_in', roomId: 'shift', code: 'SB-TST2' }));
  });
});

/**
 * ตารางเปลี่ยนสถานะมีสองที่ (applyBookingAction กับ firestore.rules) ชุดนี้ลองทุกสถานะ ทุกการกระทำ และทุกขอบของเวลา
 * แล้วเทียบว่าสองที่ตัดสินตรงกัน ใช้พื้นที่ทดลองเพราะตั้งเวลาได้
 */
describe('ตารางเปลี่ยนสถานะตรงกับโค้ดของหน้าเว็บ', () => {
  const DATE = '2026-12-19';
  const START = minuteOf('13:00');
  const END = minuteOf('15:00');

  const states: [string, Partial<Booking>][] = [
    ['รอยืนยัน', { status: 'pending' }],
    ['รอยืนยันและรอเจ้าของร้าน', { status: 'pending', needsOwnerDecision: true }],
    ['ยืนยันแล้ว', { status: 'confirmed' }],
    ['ยืนยันแล้วและรอเจ้าของร้าน', { status: 'confirmed', needsOwnerDecision: true }],
    ['เช็กอินแล้ว', { status: 'checked_in' }],
    ['ยกเลิกแล้ว', { status: 'cancelled', blocksAvailability: false }],
    ['ไม่มาตามนัด ยังกันห้อง', { status: 'no_show' }],
    ['ไม่มาตามนัด ปล่อยห้องแล้ว', { status: 'no_show', blocksAvailability: false }],
  ];

  const moments = [START - 16, START - 15, START - 1, START, START + 14, START + 15, END - 1, END];

  const attempts: [BookingAction, BookingEventType, Partial<Booking>][] = [
    [{ type: 'confirm', depositReceived: true, note: '' }, 'confirmed', { status: 'confirmed', depositReceived: true }],
    [{ type: 'check_in', note: '' }, 'checked_in', { status: 'checked_in' }],
    [{ type: 'cancel', reason: 'เหตุผล' }, 'cancelled', { status: 'cancelled', blocksAvailability: false }],
    [{ type: 'no_show', note: '', releaseRoom: true }, 'no_show', { status: 'no_show', blocksAvailability: false }],
    [{ type: 'no_show', note: '', releaseRoom: false }, 'no_show', { status: 'no_show' }],
    [{ type: 'release_room', note: '' }, 'room_released', { blocksAvailability: false }],
    [{ type: 'escalate', note: 'เรื่อง' }, 'escalated', { needsOwnerDecision: true }],
    [{ type: 'owner_decide', note: 'ผล' }, 'owner_decided', { needsOwnerDecision: false }],
  ];

  const actors: Actor[] = [{ kind: 'staff', staffId: 'owner-nan' }, CUSTOMER];

  let admin: Firestore;
  beforeEach(() => {
    admin = connectAsAdmin();
  });

  function accepts(before: Booking, action: BookingAction, actor: Actor, at: number): boolean {
    // ลูกค้าทำได้อย่างเดียวคือยกเลิก (authorizeAction ใน bookingPolicy.ts)
    if (actor.kind === 'customer' && action.type !== 'cancel') return false;
    try {
      applyBookingAction(before, action, actor, at, businessRules);
      return true;
    } catch (error) {
      if (error instanceof BookingRuleError) return false;
      throw error;
    }
  }

  it.each(states)('%s', async (_name, state) => {
    const uid = 'owner-phone';
    const db = connectAs(uid);
    await openStaffSession(db, uid, 'owner-nan');
    const room = rooms[0];
    const pending = createBookingRecord({
      id: 'SB-S1',
      draft: {
        roomId: room.id,
        selection: { date: DATE, startMinute: START, durationMinutes: END - START },
        attendeeCount: 2,
        customer: { name: 'ก', phone: '0800000001', lineName: '' },
        note: '',
        channel: 'web',
      },
      room,
      rules: businessRules,
      actor: CUSTOMER,
      nowMs: fromShopDateTime({ date: DATE, minute: 60 }),
      confirmImmediately: false,
      depositReceived: false,
    });
    const before: Booking = { ...pending, ...state };
    const cells = cellsFor(before, grid);
    const mismatches: string[] = [];

    await Promise.all(
      moments.flatMap((minute) =>
        attempts.flatMap(([action, type, effect]) =>
          actors.map(async (actor) => {
            // ผู้ดูแลจัดสภาพตั้งต้นให้ (รวมถึงให้ผู้ทดสอบเป็นเจ้าของรายการ) แล้วผู้ทดสอบลองเปลี่ยนสถานะ
            const space = createSandboxSpace();
            const expiry = expiryFields(space, Date.now());
            const adminRefs = spaceRefs(admin, space);
            await setDoc(adminRefs.booking('b'), {
              ...toBookingDoc(before, { space, ownerUid: uid }),
              sAt: serverTimestamp(),
              ...expiry,
            });
            await setDoc(adminRefs.roomDay(before.roomId, before.date), {
              roomId: before.roomId,
              date: before.date,
              taken: before.blocksAvailability ? cells : [],
              lastOp: 'seed',
              lastBid: '',
              sAt: serverTimestamp(),
              ...expiry,
            });

            const at = fromShopDateTime({ date: DATE, minute });
            const after: Booking = {
              ...before,
              ...effect,
              revision: before.revision + 1,
              updatedAt: at,
              history: [...before.history, { at, actor, type, detail: '' }],
            };
            const refs = spaceRefs(db, space);
            const batch = writeBatch(db);
            batch.update(refs.booking('b'), { ...toBookingUpdate(after), sAt: serverTimestamp() });
            if (before.blocksAvailability && !after.blocksAvailability) {
              batch.set(refs.roomDay(before.roomId, before.date), {
                roomId: before.roomId,
                date: before.date,
                taken: [],
                lastOp: 'release',
                lastBid: 'b',
                sAt: serverTimestamp(),
                ...expiry,
              });
            }
            const expected = accepts(before, action, actor, at) ? 'allowed' : 'denied';
            const actual = await verdict(batch.commit());
            if (actual !== expected) {
              mismatches.push(`${type} โดย ${actor.kind} นาทีที่ ${minute}: โค้ด ${expected} กติกา ${actual}`);
            }
          }),
        ),
      ),
    );
    expect(mismatches).toEqual([]);
  });
});

describe('พื้นที่ทดลอง', () => {
  it('ทุกเอกสารต้องมีวันหมดอายุไม่เกินที่กำหนด', async () => {
    const db = connectAs('tester');
    const space = createSandboxSpace();
    const createdAt = fromShopDateTime({ date: '2026-12-19', minute: 890 });
    const spec: CreateSpec = { space, uid: 'tester', date: '2026-12-20', createdAt };
    const farFuture = Timestamp.fromMillis(Date.now() + 60 * 86_400_000);
    await expectDenied(submit(db, { ...spec, booking: { expireAt: farFuture } }));
    await expectDenied(submit(db, { ...spec, day: { expireAt: farFuture } }));
    await expectAllowed(submit(db, spec));
  });
});

describe('เพดานของฐานข้อมูล', () => {
  /** Firestore ปฏิเสธคำขอที่ทำให้กติกาประเมินเกินจำนวนนี้ */
  const MAX_EXPRESSIONS = 1000;

  async function costOf(operation: () => Promise<unknown>): Promise<number> {
    const before = await evaluatedExpressions();
    await operation();
    return (await evaluatedExpressions()) - before;
  }

  it('การจองและการยืนยันพร้อมปล่อยห้องไม่เข้าใกล้เพดานจำนวน expression', async () => {
    const db = connectAs('front-desk');
    const morning: Actor = { kind: 'staff', staffId: 'staff-morning' };
    await openStaffSession(db, 'front-desk', 'staff-morning');
    const refs = spaceRefs(db, MAIN_SPACE);
    let created!: Awaited<ReturnType<typeof submit>>;

    const create = await costOf(async () => {
      created = await submit(db, { actor: morning, confirmImmediately: true });
    });
    const cancel = await costOf(async () => {
      const { bid, booking } = created;
      const next = applyBookingAction(booking, { type: 'cancel', reason: 'x' }, morning, Date.now(), businessRules);
      const batch = writeBatch(db);
      batch.update(refs.booking(bid), { ...toBookingUpdate(next), sAt: serverTimestamp() });
      batch.set(refs.roomDay(booking.roomId, booking.date), {
        roomId: booking.roomId,
        date: booking.date,
        taken: [],
        lastOp: 'release',
        lastBid: bid,
        sAt: serverTimestamp(),
      });
      await batch.commit();
    });

    // นับรวมทุกเอกสารในการเขียนครั้งเดียว ซึ่งมากกว่าที่ฐานข้อมูลนับ (นับต่อเอกสาร)
    console.log(`expression ที่ใช้: จอง ${create} · ยกเลิกพร้อมคืนห้อง ${cancel}`);
    expect(create).toBeGreaterThan(0);
    expect(create).toBeLessThan(MAX_EXPRESSIONS);
    expect(cancel).toBeGreaterThan(0);
    expect(cancel).toBeLessThan(MAX_EXPRESSIONS);
  });
});

describe('เลขรุ่นของกติกา', () => {
  it('ถามด้วยเลขที่ตรงได้คำตอบว่าไม่มีเอกสาร ถามด้วยเลขอื่นถูกปฏิเสธ แม้ไม่มี uid', async () => {
    const version = /version == '([0-9a-f]{12})'/.exec(rulesText)?.[1] ?? '';
    const db = connectWithoutUser();
    expect((await getDoc(doc(db, 'rulesVersion', version))).exists()).toBe(false);
    await expectDenied(getDoc(doc(db, 'rulesVersion', '000000000000')));
  });
});
