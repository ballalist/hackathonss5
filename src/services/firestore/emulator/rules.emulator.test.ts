import {
  type Firestore,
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
import { businessRules, findOpenDate, lastOpenBookableDate } from '../../../domain/businessRules';
import { addDays, fromShopDateTime, toShopDateTime, weekdayOf } from '../../../domain/time';
import type { IsoDate } from '../../../domain/types';
import { MAIN_SPACE, createSandboxSpace, lookupIdFor } from '../bookingDoc';
import { expiryFields, spaceRefs } from '../refs';
import {
  type BookingSpec,
  type Data,
  LONG_AGO,
  TOMORROW,
  cellsBetween,
  expectAllowed,
  expectDenied,
  prepareBooking,
  submitBooking,
  verdict,
} from './directWrites';
import {
  clearDatabase,
  closeConnections,
  connectAs,
  connectAsAdmin,
  connectWithoutUser,
  minuteOf,
  openDateFromNow,
} from './harness';

/** ทดสอบ firestore.rules: การสร้างรายการจองและการอ่านข้อมูล (การแก้รายการและสิทธิ์พนักงานอยู่ใน rulesChanges) */

beforeEach(clearDatabase);
afterEach(closeConnections);

const today = toShopDateTime(Date.now()).date;

describe('สร้างรายการจองโดยไม่ผ่านหน้าเว็บ', () => {
  it('คำขอที่ถูกต้องผ่าน ทุกห้อง ตั้งแต่ร้านเปิดจนร้านปิด และวันสุดท้ายที่จองล่วงหน้าได้', async () => {
    const db = connectAs('customer-a');
    for (const room of rooms) {
      for (const durationMinutes of [60, 90, 120, 210, 240]) {
        await clearDatabase();
        const start = durationMinutes === 240 ? '16:00' : '09:00';
        await expectAllowed(submitBooking(db, { roomId: room.id, start, durationMinutes }));
      }
    }
    await clearDatabase();
    await expectAllowed(submitBooking(db, { date: lastOpenBookableDate(today, businessRules), start: '19:00' }));
  });

  /** ประวัติของคำขอ ที่เปลี่ยนบางช่องของเหตุการณ์แรก */
  const firstEvent = (changes: Data): BookingSpec => ({
    booking: ({ history }) => ({ history: [{ ...history[0], ...changes }] }),
  });

  /** ข้อมูลผู้จองที่เปลี่ยนบางช่อง ทางเข้าของการค้นหาตรงกับเบอร์ที่เปลี่ยนเสมอ จึงถูกปฏิเสธเพราะช่องที่เปลี่ยนเท่านั้น */
  const customerWith = (changes: Data): BookingSpec => ({
    booking: ({ id, customer }) => {
      const changed = { ...customer, ...changes };
      return { customer: changed, lookupId: lookupIdFor(MAIN_SPACE, id, changed.phone) };
    },
  });

  const invalidBookings: [string, BookingSpec][] = [
    ['ตั้งราคาเอง', { booking: { totalPrice: 1, depositAmount: 1 } }],
    ['ตั้งมัดจำเป็นศูนย์', { booking: { depositAmount: 0 } }],
    ['ยืนยันให้ตัวเอง', { confirmImmediately: true }],
    ['เปลี่ยนเฉพาะสถานะเป็นยืนยันแล้ว', { booking: { status: 'confirmed' } }],
    ['บอกว่าจ่ายมัดจำแล้ว', { booking: { depositReceived: true } }],
    ['ส่งเรื่องให้เจ้าของร้านตั้งแต่ตอนสร้าง', { booking: { needsOwnerDecision: true } }],
    ['ไม่กันห้อง', { booking: { blocksAvailability: false } }],
    ['อ้างว่ามาจาก LINE', { channel: 'line' }],
    ['จองในชื่อผู้ใช้อื่น', { uid: 'customer-b' }],
    ['ไม่บอกว่าใครเป็นเจ้าของ', { booking: { ownerUid: '' } }],
    ['คนเกินความจุ', { booking: { attendeeCount: 5 } }],
    ['จำนวนคนเป็นศูนย์', { booking: { attendeeCount: 0 } }],
    ['จำนวนคนไม่ใช่จำนวนเต็ม', { booking: { attendeeCount: 1.5 } }],
    ['มัดจำมีเศษสตางค์', { booking: { depositAmount: 100.5 } }],
    ['ห้องที่ไม่มีอยู่', { booking: { roomId: 'penthouse' } }],
    ['เบอร์โทรไม่ใช่ตัวเลข', customerWith({ phone: 'abc' })],
    ['เบอร์โทรไม่ขึ้นต้นด้วยศูนย์', customerWith({ phone: '6680000001' })],
    ['เบอร์โทรยาวเกิน', customerWith({ phone: '08000000011' })],
    ['ไม่มีชื่อผู้จอง', customerWith({ name: '' })],
    ['ชื่อไม่ใช่ข้อความ', customerWith({ name: ['ก'] })],
    ['ชื่อยาวเกิน', customerWith({ name: 'ก'.repeat(81) })],
    ['ชื่อใน LINE ไม่ใช่ข้อความ', customerWith({ lineName: [] })],
    ['ชื่อใน LINE ยาวเกิน', customerWith({ lineName: 'ก'.repeat(61) })],
    ['แอบใส่ช่องเพิ่มในข้อมูลลูกค้า', customerWith({ vip: true })],
    ['หมายเหตุยาวเกิน', { booking: { note: 'ก'.repeat(301) } }],
    ['หมายเหตุไม่ใช่ข้อความ', { booking: { note: { text: 'ก' } } }],
    ['แอบใส่ช่องเพิ่ม', { booking: { isVip: true } }],
    ['รหัสผิดรูปแบบ', { code: 'SB-0000' }],
    ['ทางเข้าของการค้นหาไม่ตรงกับรหัสและเบอร์โทร', { booking: { lookupId: lookupIdFor(MAIN_SPACE, 'SB-TEST', '0899999999') } }],
    ['เริ่มที่ฉบับอื่น', { booking: { revision: 2 } }],
    ['อ้างว่าเป็นข้อมูลตัวอย่าง', { booking: { seed: true, ownerUid: '' } }],
    ['ใช้เวลาของเครื่องแทนเวลาของฐานข้อมูล', { booking: { sAt: LONG_AGO } }],
    ['ย้อนเวลาที่สร้าง', { createdAt: Date.now() - 3_600_000 }],
    ['เวลาที่สร้างอยู่ในอนาคต', { createdAt: Date.now() + 3_600_000 }],
    ['เวลาแก้ไขล่าสุดไม่ตรงกับเวลาที่สร้าง', { booking: ({ createdAt }) => ({ updatedAt: createdAt + 1 }) }],
    ['เวลาเริ่มไม่ลงรอบ', { start: '10:15' }],
    ['เริ่มก่อนร้านเปิด', { start: '08:00' }],
    ['สิ้นสุดหลังร้านปิด', { start: '19:30' }],
    ['สั้นกว่าขั้นต่ำ', { durationMinutes: 30 }],
    ['ยาวกว่าที่จองได้', { durationMinutes: 270 }],
    ['ระยะเวลาไม่ลงรอบ', { durationMinutes: 75 }],
    ['วันที่ผ่านมาแล้ว', { date: findOpenDate(addDays(today, -1), businessRules, -1) }],
    ['ล่วงหน้าเกินกำหนด', { date: openDateFromNow(businessRules.maxAdvanceDays + 1), start: '09:00' }],
    ['ประวัติบอกว่าพนักงานเป็นผู้สร้าง', firstEvent({ actor: { kind: 'staff', staffId: 'staff-morning' } })],
    ['ประวัติเริ่มด้วยเหตุการณ์อื่น', firstEvent({ type: 'confirmed' })],
    ['เวลาในประวัติไม่ตรงกับเวลาที่สร้าง', firstEvent({ at: Date.now() - 1000 })],
    ['รายละเอียดในประวัติไม่ใช่ข้อความ', firstEvent({ detail: ['ก'] })],
    ['ประวัติมีเหตุการณ์เกิน', { booking: ({ history }) => ({ history: [history[0], history[0]] }) }],
    ['ไม่กันช่องในตารางห้องว่าง', { skip: ['day'] }],
    ['ไม่จองรหัส', { skip: ['code'] }],
    ['ไม่สร้างทางเข้าของการค้นหา', { skip: ['lookup'] }],
    ['กันช่องไม่ครบ', { day: { taken: ['10:00'] } }],
    ['กันช่องเกิน', { day: { taken: ['10:00', '10:15', '10:30', '10:45', '11:00', '11:15'] } }],
    ['กันช่องให้รายการอื่น', { day: { lastBid: 'someone-else' } }],
    ['บันทึกตารางเป็นการคืนห้อง', { day: { lastOp: 'release' } }],
    ['บันทึกตารางเป็นข้อมูลตัวอย่าง', { day: { lastOp: 'seed', lastBid: '' } }],
    ['ใช้เวลาของเครื่องในตารางห้องว่าง', { day: { sAt: LONG_AGO } }],
    ['แอบใส่ช่องเพิ่มในตารางห้องว่าง', { day: { note: 'ก' } }],
    ['แอบใส่ช่องเพิ่มในเอกสารรหัส', { codeDoc: { note: 'ก' } }],
    ['แอบใส่ช่องเพิ่มในทางเข้าของการค้นหา', { lookupDoc: { note: 'ก' } }],
    // เอกสารที่มีวันหมดอายุถูกลบเอง ข้อมูลจริงของร้านจึงต้องไม่มี
    ['ใส่วันหมดอายุให้รายการจองจริง', { booking: { expireAt: TOMORROW } }],
    ['ใส่วันหมดอายุให้ตารางห้องว่างจริง', { day: { expireAt: TOMORROW } }],
    ['ใส่วันหมดอายุให้รหัสจริง', { codeDoc: { expireAt: TOMORROW } }],
    ['ใส่วันหมดอายุให้ทางเข้าของการค้นหาจริง', { lookupDoc: { expireAt: TOMORROW } }],
  ];

  it.each(invalidBookings)('ไม่รับ: %s', async (_name, spec) => {
    const db = connectAs('customer-a');
    await expectDenied(submitBooking(db, spec));
    await expectAllowed(submitBooking(db));
  });

  it('ไม่รับวันหยุดประจำสัปดาห์และวันหยุดพิเศษ', async () => {
    const db = connectAs('customer-a');
    const upcoming = Array.from({ length: 29 }, (_, index) => addDays(today, index + 1));
    const monday = upcoming.find((date) => weekdayOf(date) === 1);
    expect(monday).toBeDefined();
    await expectDenied(submitBooking(db, { date: monday }));
    for (const { date } of businessRules.closedDates) {
      if (upcoming.includes(date)) await expectDenied(submitBooking(db, { date }));
    }
  });

  // พื้นที่ทดลองตั้งเวลาปัจจุบันเองได้ จึงเลือกวันและเวลาที่ต้องการทดสอบได้
  const bookedAt = (now: string, date: IsoDate, minute: string): BookingSpec => ({
    space: createSandboxSpace(),
    uid: 'tester',
    date,
    createdAt: fromShopDateTime({ date: now, minute: minuteOf(minute) }),
  });

  it('ทุกวันในสัปดาห์จองได้ยกเว้นวันจันทร์ รวมถึงวันและเดือนที่ขึ้นต้นด้วยศูนย์', async () => {
    const db = connectAs('tester');
    const week = Array.from({ length: 7 }, (_, index) => addDays('2026-09-07', index));
    for (const date of [...week, '2026-08-08', '2026-08-09']) {
      const expected = weekdayOf(date) === 1 ? 'denied' : 'allowed';
      expect([date, await verdict(submitBooking(db, bookedAt(addDays(date, -1), date, '10:00')))]).toEqual([date, expected]);
    }
  });

  it('เวลาเริ่มที่ผ่านไปแล้วของวันนี้จองไม่ได้', async () => {
    const db = connectAs('tester');
    const spec = bookedAt('2026-12-19', '2026-12-19', '14:00');
    await expectDenied(submitBooking(db, { ...spec, start: '13:30' }));
    await expectDenied(submitBooking(db, { ...spec, start: '14:00' }));
    await expectAllowed(submitBooking(db, { ...spec, start: '14:30' }));
  });

  it('วันหนึ่งเขียนได้แบบเดียว และต้องมีอยู่ในปฏิทิน ห้องหนึ่งจึงมีตารางของวันนั้นฉบับเดียว', async () => {
    const db = connectAs('tester');
    const date = openDateFromNow(3);
    for (const alias of [`${date}x`, date.replace(/-/g, '.')]) {
      await expectDenied(submitBooking(db, { uid: 'tester', booking: { date: alias } }));
    }
    const lateNovember = bookedAt('2026-11-20', '2026-12-01', '10:00');
    await expectDenied(submitBooking(db, { ...lateNovember, date: '2026-11-31' }));
    await expectAllowed(submitBooking(db, lateNovember));
  });

  it('ไม่มี uid สร้างรายการจองหรือพื้นที่ทดลองไม่ได้', async () => {
    const space = createSandboxSpace();
    await expectDenied(submitBooking(connectWithoutUser()));
    await expectDenied(
      setDoc(spaceRefs(connectWithoutUser(), space).marker, { sAt: serverTimestamp(), ...expiryFields(space, Date.now()) }),
    );
  });

  it('รหัสที่มีผู้ใช้แล้วใช้ซ้ำไม่ได้', async () => {
    const db = connectAs('customer-a');
    await expectAllowed(submitBooking(db));
    await expectDenied(submitBooking(db, { roomId: 'shift' }));
    await expectAllowed(submitBooking(db, { roomId: 'shift', code: 'SB-TST2' }));
  });
});

describe('ตารางห้องว่างถูกแก้โดยไม่ผ่านหน้าเว็บ', () => {
  it('จองทับโดยลบช่องของคนอื่นออก เขียนทับทั้งตาราง หรือใส่ช่องซ้ำ ไม่ได้', async () => {
    await submitBooking(connectAs('customer-a'));
    const firstCells = cellsBetween('10:00', '11:00');
    const attacker = connectAs('customer-b');
    const attack: BookingSpec = { uid: 'customer-b', code: 'SB-EVLL', start: '10:30' };
    await expectDenied(submitBooking(attacker, attack));
    await expectDenied(submitBooking(attacker, { ...attack, takenBefore: firstCells }));
    await expectDenied(submitBooking(attacker, { ...attack, start: '13:00' }));
    await expectAllowed(submitBooking(attacker, { ...attack, start: '13:00', takenBefore: firstCells }));
  });

  it('สองรายการใช้การกันช่องครั้งเดียวกันไม่ได้', async () => {
    const db = connectAs('customer-a');
    const first = prepareBooking(db, { code: 'SB-AAAA' });
    const second = prepareBooking(db, { code: 'SB-BBBB', skip: ['day'] });
    const together = writeBatch(db);
    first.addTo(together);
    second.addTo(together);
    await expectDenied(together.commit());

    const alone = writeBatch(db);
    first.addTo(alone);
    await expectAllowed(alone.commit());
  });

  const elsewhere: [string, Pick<BookingSpec, 'roomId' | 'date'>][] = [
    ['ห้องอื่น', { roomId: 'shift' }],
    ['วันอื่น', { date: openDateFromNow(6) }],
  ];

  it.each(elsewhere)('กันช่องของ%sพ่วงไปกับการจองไม่ได้', async (_name, place) => {
    const db = connectAs('customer-a');
    const { booking, day, addTo } = prepareBooking(db);
    const table = spaceRefs(db, MAIN_SPACE).roomDay(place.roomId ?? booking.roomId, place.date ?? booking.date);
    // เนื้อหาบอกห้องและวันตามชื่อเอกสาร หรือคัดลอกจากตารางของรายการที่จองมาทั้งฉบับ
    for (const content of [{ ...day, ...place }, day]) {
      const batch = writeBatch(db);
      addTo(batch);
      batch.set(table, content);
      await expectDenied(batch.commit());
    }
  });

  it('ชื่อเอกสารของรายการที่ผู้ดูแลลบไปแล้ว ใช้สร้างรายการทับเวลาของคนอื่นไม่ได้', async () => {
    await submitBooking(connectAs('customer-a'), { start: '13:00' });
    const occupied = cellsBetween('13:00', '14:00');
    const { bid } = await submitBooking(connectAs('customer-b'), {
      uid: 'customer-b',
      code: 'SB-BBBB',
      takenBefore: occupied,
    });
    await deleteDoc(spaceRefs(connectAsAdmin(), MAIN_SPACE).booking(bid));

    // ตารางยังระบุว่ารายการที่ถูกลบเป็นผู้กันช่องล่าสุด
    const attacker = connectAs('customer-c');
    const attack: BookingSpec = { uid: 'customer-c', bid, code: 'SB-CCCC', start: '13:00', skip: ['day'] };
    await expectDenied(submitBooking(attacker, attack));
    const takenBefore = [...occupied, ...cellsBetween('10:00', '11:00')];
    await expectAllowed(submitBooking(attacker, { ...attack, start: '16:00', takenBefore, skip: [] }));
  });

  it('ใส่ตารางตัวอย่างเพื่อปิดห้องในข้อมูลจริงของร้านไม่ได้', async () => {
    const db = connectAs('customer-a');
    const date = openDateFromNow(3);
    const closed = { roomId: 'tab', date, taken: ['09:00'], lastOp: 'seed', lastBid: '', sAt: serverTimestamp() };
    await expectDenied(setDoc(spaceRefs(db, MAIN_SPACE).roomDay('tab', date), closed));
    const space = createSandboxSpace();
    await expectAllowed(setDoc(spaceRefs(db, space).roomDay('tab', date), { ...closed, ...expiryFields(space, Date.now()) }));
  });
});

describe('อ่านข้อมูล', () => {
  let bid: string;

  beforeEach(async () => {
    ({ bid } = await submitBooking(connectAs('customer-a')));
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
    const refs = spaceRefs(connectAs('customer-b'), MAIN_SPACE);
    await expectDenied(getDoc(refs.code('SB-TEST')));
    await expectDenied(getDocs(refs.lookup('x').parent));
    const unknown = await getDoc(refs.lookup(lookupIdFor(MAIN_SPACE, 'SB-TEST', '0899999999')));
    expect(unknown.exists()).toBe(false);
  });

  it('จองรหัสไว้ลอย ๆ โดยไม่มีรายการจองของรหัสนั้น ไม่ได้', async () => {
    const refs = spaceRefs(connectAs('customer-a'), MAIN_SPACE);
    await expectDenied(setDoc(refs.code('SB-FREE'), { bid: 'nothing' }));
    await expectDenied(setDoc(refs.code('SB-FREE'), { bid }));
  });

  it('สร้างทางเข้าของการค้นหาที่ชี้ไปหารายการของคนอื่น ไม่ได้', async () => {
    const refs = spaceRefs(connectAs('customer-b'), MAIN_SPACE);
    await expectDenied(setDoc(refs.lookup('back-door'), { bid }));
    await expectDenied(setDoc(refs.lookup('back-door'), { bid, seed: true }));
  });

  it('ขอสิทธิ์อ่านรายการโดยไม่มีทางเข้าที่ถูกต้อง หรือขอให้คนอื่น ไม่ได้', async () => {
    const refs = spaceRefs(connectAs('customer-b'), MAIN_SPACE);
    const lookupId = lookupIdFor(MAIN_SPACE, 'SB-TEST', '0800000001');
    const grant = { uid: 'customer-b', bid, lookupId, sAt: serverTimestamp() };
    await expectDenied(setDoc(refs.grant('customer-b', bid), { ...grant, lookupId: 'guess' }));
    await expectDenied(setDoc(refs.grant('customer-c', bid), { ...grant, uid: 'customer-c' }));
    await expectDenied(setDoc(refs.grant('customer-b', 'other'), { ...grant, bid: 'other' }));
    await expectAllowed(setDoc(refs.grant('customer-b', bid), grant));
    await expectAllowed(getDoc(refs.booking(bid)));
    await expectDenied(getDoc(spaceRefs(connectAs('customer-c'), MAIN_SPACE).grant('customer-b', bid)));
  });

  it('ใช้ทางเข้าของรายการตัวเองเปิดรายการของคนอื่นไม่ได้', async () => {
    const db = connectAs('customer-b');
    const refs = spaceRefs(db, MAIN_SPACE);
    const own = await submitBooking(db, { uid: 'customer-b', code: 'SB-BBBB', roomId: 'shift' });
    const lookupId = lookupIdFor(MAIN_SPACE, 'SB-BBBB', '0800000001');
    const grant = { uid: 'customer-b', bid: own.bid, lookupId, sAt: serverTimestamp() };
    await expectDenied(setDoc(refs.grant('customer-b', bid), grant));
    await expectDenied(getDoc(refs.booking(bid)));
    for (const change of [{ note: 'ก' }, { sAt: LONG_AGO }, { expireAt: TOMORROW }]) {
      await expectDenied(setDoc(refs.grant('customer-b', own.bid), { ...grant, ...change }));
    }
    await expectAllowed(setDoc(refs.grant('customer-b', own.bid), grant));
  });

  it('พื้นที่ข้อมูลชื่ออื่นใช้ไม่ได้', async () => {
    const db = connectAs('customer-a');
    await expectDenied(getDocs(spaceRefs(db, 'other').roomDays));
    await expectDenied(submitBooking(db, { space: 'other', code: 'SB-TST2' }));
    await expectDenied(setDoc(doc(db, 'anything', 'x'), { a: 1 }));
    await expectDenied(setDoc(doc(db, 'spaces', MAIN_SPACE), { sAt: serverTimestamp() }));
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
