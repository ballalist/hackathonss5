import {
  type DocumentData,
  type DocumentReference,
  type Firestore,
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
import { rooms } from '../../../data/rooms';
import { createSeedBookings } from '../../../data/seedBookings';
import { createBookingRecord } from '../../../domain/bookingFactory';
import { type BookingAction, BookingRuleError, applyBookingAction } from '../../../domain/bookingStatus';
import { businessRules } from '../../../domain/businessRules';
import { fromShopDateTime } from '../../../domain/time';
import type { Actor, Booking, BookingEvent, BookingEventType } from '../../../domain/types';
import { MAIN_SPACE, createSandboxSpace, lookupIdFor, toBookingDoc, toBookingUpdate } from '../bookingDoc';
import { type SpaceRefs, expiryFields, spaceRefs } from '../refs';
import { cellsFor } from '../roomDay';
import {
  type BookingSpec,
  CUSTOMER,
  type Data,
  FAR_FUTURE,
  LONG_AGO,
  cellsBetween,
  expectAllowed,
  expectDenied,
  expireStaffSession,
  grid,
  openStaffSession,
  submitBooking,
  verdict,
  withChanges,
} from './directWrites';
import { clearDatabase, closeConnections, connectAs, connectAsAdmin, minuteOf, openDateFromNow } from './harness';

/** ทดสอบ firestore.rules: การแก้รายการจอง สิทธิ์ของพนักงาน และพื้นที่ทดลอง (การสร้างรายการอยู่ใน rules) */

const MORNING: Actor = { kind: 'staff', staffId: 'staff-morning' };
const OWNER: Actor = { kind: 'staff', staffId: 'owner-nan' };

beforeEach(clearDatabase);
afterEach(closeConnections);

describe('แก้รายการโดยไม่ผ่านหน้าเว็บ', () => {
  let bid: string;
  let booking: Booking;
  let db: Firestore;
  let refs: SpaceRefs;

  beforeEach(async () => {
    db = connectAs('customer-a');
    refs = spaceRefs(db, MAIN_SPACE);
    ({ bid, booking } = await submitBooking(db));
  });

  function cancelled(overrides: Data = {}, target: Booking = booking): Data {
    const next = applyBookingAction(target, { type: 'cancel', reason: '' }, CUSTOMER, Date.now(), businessRules);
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

  function commitCancel(target: Firestore, update: Data, ...days: Data[]): Promise<void> {
    const targetRefs = spaceRefs(target, MAIN_SPACE);
    const batch = writeBatch(target);
    batch.update(targetRefs.booking(bid), update as UpdateData<DocumentData>);
    days.forEach((day) => batch.set(targetRefs.roomDay(day.roomId as string, day.date as string), day));
    return batch.commit();
  }

  it('เจ้าของยกเลิกพร้อมคืนช่องได้ คนอื่นยกเลิกให้ไม่ได้', async () => {
    await expectDenied(commitCancel(connectAs('customer-b'), cancelled(), releasedDay()));
    await expectAllowed(commitCancel(db, cancelled(), releasedDay()));
  });

  it('ยกเลิกโดยไม่คืนช่อง หรือคืนช่องโดยไม่ยกเลิก ไม่ได้', async () => {
    const day = refs.roomDay(booking.roomId, booking.date);
    await expectDenied(commitCancel(db, cancelled()));
    await expectDenied(setDoc(day, releasedDay()));
    await expectDenied(setDoc(day, releasedDay({ lastOp: 'seed', lastBid: '' })));
  });

  it('คืนช่องของคนอื่นพร้อมกับรายการของตัวเองไม่ได้', async () => {
    const takenBefore = cellsFor(booking, grid);
    await submitBooking(connectAs('customer-b'), { uid: 'customer-b', code: 'SB-TST2', start: '13:00', takenBefore });
    await expectDenied(commitCancel(db, cancelled(), releasedDay()));
    await expectAllowed(commitCancel(db, cancelled(), releasedDay({ taken: cellsBetween('13:00', '14:00') })));
  });

  const elsewhere: [string, Pick<BookingSpec, 'roomId' | 'date'>][] = [
    ['ห้องอื่น', { roomId: 'shift' }],
    ['วันอื่น', { date: openDateFromNow(6) }],
  ];

  it.each(elsewhere)('ยกเลิกรายการของตัวเองแล้วคืนช่องของ%sพ่วงไปด้วยไม่ได้', async (_name, place) => {
    await submitBooking(connectAs('customer-b'), { uid: 'customer-b', code: 'SB-TST2', ...place });
    await expectDenied(commitCancel(db, cancelled(), releasedDay(), releasedDay(place)));
    await expectAllowed(commitCancel(db, cancelled(), releasedDay()));
  });

  it('ยกเลิกไปแล้ว คืนช่องซ้ำหลังคนอื่นจองช่วงนั้น ไม่ได้', async () => {
    await expectAllowed(commitCancel(db, cancelled(), releasedDay()));
    await submitBooking(connectAs('customer-b'), { uid: 'customer-b', code: 'SB-TST2' });
    await expectDenied(setDoc(refs.roomDay(booking.roomId, booking.date), releasedDay()));
  });

  it('ยกเลิกไปแล้ว กันช่องเดิมไว้ต่อโดยไม่มีการจอง ไม่ได้', async () => {
    await expectAllowed(commitCancel(db, cancelled(), releasedDay()));
    const claimedAgain = releasedDay({ lastOp: 'claim', taken: cellsFor(booking, grid) });
    await expectDenied(setDoc(refs.roomDay(booking.roomId, booking.date), claimedAgain));
  });

  it('ยกเลิกสองรายการแต่คืนช่องให้รายการเดียว ไม่ได้', async () => {
    const takenBefore = cellsFor(booking, grid);
    const second = await submitBooking(db, { code: 'SB-TST2', start: '13:00', takenBefore });
    const batch = writeBatch(db);
    batch.update(refs.booking(bid), cancelled() as UpdateData<DocumentData>);
    batch.update(refs.booking(second.bid), cancelled({}, second.booking) as UpdateData<DocumentData>);
    batch.set(refs.roomDay(booking.roomId, booking.date), releasedDay({ taken: cellsFor(second.booking, grid) }));
    await expectDenied(batch.commit());
  });

  function cancelledEvent(changes: Data = {}): BookingEvent {
    return { at: Date.now(), actor: CUSTOMER, type: 'cancelled', detail: '', ...changes };
  }

  const tampering: [string, () => Data][] = [
    ['เปลี่ยนราคา', () => ({ totalPrice: 0 })],
    ['เปลี่ยนเจ้าของ', () => ({ ownerUid: 'customer-b' })],
    ['เปลี่ยนเบอร์โทร', () => ({ customer: { name: 'ก', phone: '0899999999', lineName: '' } })],
    ['ข้ามเลขฉบับ', () => ({ revision: 3 })],
    ['ใช้เวลาของเครื่องแทนเวลาของฐานข้อมูล', () => ({ sAt: LONG_AGO })],
    ['เวลาแก้ไขล่าสุดไม่ตรงกับประวัติ', () => ({ updatedAt: booking.createdAt - 1 })],
    ['ลบประวัติเดิม', () => ({ history: [cancelledEvent()] })],
    ['อ้างว่าพนักงานเป็นผู้ยกเลิก', () => withEvent({ actor: MORNING })],
    ['ใส่เวลาย้อนหลัง', () => withEvent({ at: Date.now() - 3_600_000 })],
    ['ใส่เวลาที่ไม่ใช่จำนวนเต็ม', () => withEvent({ at: Date.now() + 0.5 })],
    ['ใส่ช่องแปลกปลอมในประวัติ', () => withEvent({ secret: 1 })],
    ['ใส่รายละเอียดยาวเกิน', () => withEvent({ detail: 'x'.repeat(401) })],
  ];

  /** เหตุการณ์ที่ยกเลิกถูกแก้ โดยเวลาแก้ไขล่าสุดยังตรงกับเหตุการณ์นั้น */
  function withEvent(changes: Data): Data {
    const event = cancelledEvent(changes);
    return { history: [...booking.history, event], updatedAt: event.at };
  }

  it.each(tampering)('ยกเลิกพร้อมแอบแก้อย่างอื่นไม่ได้: %s', async (_name, change) => {
    await expectDenied(commitCancel(db, cancelled({ ...withEvent({}), ...change() }), releasedDay()));
    // คำขอเดียวกันโดยไม่มีสิ่งที่แอบแก้ต้องผ่าน จึงแน่ใจว่าถูกปฏิเสธเพราะสิ่งนั้น
    await expectAllowed(commitCancel(db, cancelled(withEvent({})), releasedDay()));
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
      }),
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
      }),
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
    const refused: Data[] = [
      { key: 'wrong' },
      { staffId: 'owner-nan' },
      { staffId: 'nobody' },
      { role: 'admin' },
      { sAt: LONG_AGO },
      { expireAt: LONG_AGO },
      { expireAt: FAR_FUTURE },
      { expireAt: undefined },
    ];
    for (const change of refused) await expectDenied(openStaffSession(db, 'front-desk', 'staff-morning', change));
    await expectDenied(openStaffSession(db, 'someone-else', 'staff-morning'));
    await expectAllowed(openStaffSession(db, 'front-desk', 'staff-morning'));
    await expectDenied(getDoc(doc(connectAs('customer-a'), 'staffSessions', 'front-desk')));
  });

  it('อ่านทุกรายการได้ระหว่างสิทธิ์ยังไม่หมดอายุเท่านั้น', async () => {
    await submitBooking(connectAs('customer-a'));
    const db = connectAs('front-desk');
    const { bookings } = spaceRefs(db, MAIN_SPACE);
    const listRecent = () => getDocs(query(bookings, where('date', '>=', '2026-01-01')));
    await expectDenied(listRecent());
    await openStaffSession(db, 'front-desk', 'staff-morning');
    await expectAllowed(listRecent());
    await expireStaffSession(connectAsAdmin(), 'front-desk', 'staff-morning');
    await expectDenied(listRecent());
  });

  it('บันทึกการจองได้เฉพาะช่องทาง LINE หรือหน้าร้าน ในชื่อของตัวเอง ระหว่างสิทธิ์ยังไม่หมดอายุ', async () => {
    const db = connectAs('front-desk');
    await expectDenied(submitBooking(db, { actor: MORNING }));
    await openStaffSession(db, 'front-desk', 'staff-morning');
    await expectDenied(submitBooking(db, { actor: OWNER }));
    await expectDenied(submitBooking(db, { actor: MORNING, channel: 'web' }));
    await expectAllowed(submitBooking(db, { actor: MORNING, confirmImmediately: true }));
    await expectAllowed(submitBooking(db, { actor: MORNING, channel: 'walk_in', roomId: 'shift', code: 'SB-TST2' }));
    await expireStaffSession(connectAsAdmin(), 'front-desk', 'staff-morning');
    await expectDenied(submitBooking(db, { actor: MORNING, roomId: 'enter', code: 'SB-TST3' }));
  });

  const invalidConfirmations: [string, BookingSpec['booking']][] = [
    ['สร้างเป็นเช็กอินแล้ว', { status: 'checked_in' }],
    ['สถานะมัดจำไม่ใช่จริงหรือเท็จ', { depositReceived: 'yes' }],
    ['ประวัติมีเหตุการณ์เกิน', ({ history }) => ({ history: [...history, history[1]] })],
    ['อ้างว่าเจ้าของร้านเป็นผู้ยืนยัน', ({ history }) => ({ history: [history[0], { ...history[1], actor: OWNER }] })],
  ];

  it.each(invalidConfirmations)('บันทึกพร้อมยืนยันแบบผิดกติกาไม่ได้: %s', async (_name, booking) => {
    const db = connectAs('front-desk');
    await openStaffSession(db, 'front-desk', 'staff-morning');
    await expectDenied(submitBooking(db, { actor: MORNING, confirmImmediately: true, booking }));
    await expectAllowed(submitBooking(db, { actor: MORNING, confirmImmediately: true }));
  });
});

/** ตารางเปลี่ยนสถานะ ใช้พื้นที่ทดลองเพราะตั้งเวลาได้ */
describe('เปลี่ยนสถานะ', () => {
  const DATE = '2026-12-19';
  const START = minuteOf('13:00');
  const END = minuteOf('15:00');
  const UID = 'front-desk';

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

  /** การกระทำ ชื่อเหตุการณ์ และสิ่งที่เหตุการณ์นั้นเปลี่ยน */
  const attempts: [BookingAction, BookingEventType, Partial<Booking>][] = [
    [{ type: 'confirm', depositReceived: true, note: '' }, 'confirmed', { status: 'confirmed', depositReceived: true }],
    [{ type: 'confirm', depositReceived: false, note: '' }, 'confirmed', { status: 'confirmed', depositReceived: false }],
    [{ type: 'check_in', note: '' }, 'checked_in', { status: 'checked_in' }],
    [{ type: 'cancel', reason: 'เหตุผล' }, 'cancelled', { status: 'cancelled', blocksAvailability: false }],
    [{ type: 'no_show', note: '', releaseRoom: true }, 'no_show', { status: 'no_show', blocksAvailability: false }],
    [{ type: 'no_show', note: '', releaseRoom: false }, 'no_show', { status: 'no_show' }],
    [{ type: 'release_room', note: '' }, 'room_released', { blocksAvailability: false }],
    [{ type: 'escalate', note: 'เรื่อง' }, 'escalated', { needsOwnerDecision: true }],
    [{ type: 'owner_decide', note: 'ผล' }, 'owner_decided', { needsOwnerDecision: false }],
  ];

  let admin: Firestore;
  let db: Firestore;

  beforeEach(() => {
    admin = connectAsAdmin();
    db = connectAs(UID);
  });

  function bookingIn(state: Partial<Booking>): Booking {
    const [room] = rooms;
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
    return { ...pending, ...state };
  }

  interface Change {
    type: BookingEventType;
    effect: Partial<Booking>;
    actor?: Actor;
    minute?: number;
  }

  /** ผู้ดูแลจัดสภาพตั้งต้นในพื้นที่ใหม่ (รวมถึงให้ผู้ทดสอบเป็นเจ้าของรายการ) แล้วผู้ทดสอบลองเปลี่ยนสถานะ */
  async function attemptChange(before: Booking, change: Change): Promise<'allowed' | 'denied'> {
    const { type, effect, actor = OWNER, minute = START + 15 } = change;
    const space = createSandboxSpace();
    const expiry = expiryFields(space, Date.now());
    const adminRefs = spaceRefs(admin, space);
    const day = { roomId: before.roomId, date: before.date, sAt: serverTimestamp(), ...expiry };
    await setDoc(adminRefs.booking('b'), {
      ...toBookingDoc(before, { space, ownerUid: UID }),
      sAt: serverTimestamp(),
      ...expiry,
    });
    const taken = before.blocksAvailability ? cellsFor(before, grid) : [];
    await setDoc(adminRefs.roomDay(before.roomId, before.date), { ...day, taken, lastOp: 'seed', lastBid: '' });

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
      batch.set(refs.roomDay(before.roomId, before.date), { ...day, taken: [], lastOp: 'release', lastBid: 'b' });
    }
    return verdict(batch.commit());
  }

  function accepts(before: Booking, action: BookingAction, actor: Actor, minute: number): boolean {
    // ลูกค้าทำได้อย่างเดียวคือยกเลิก (authorizeAction ใน bookingPolicy.ts)
    if (actor.kind === 'customer' && action.type !== 'cancel') return false;
    try {
      applyBookingAction(before, action, actor, fromShopDateTime({ date: DATE, minute }), businessRules);
      return true;
    } catch (error) {
      if (error instanceof BookingRuleError) return false;
      throw error;
    }
  }

  /**
   * ตารางเปลี่ยนสถานะมีสองที่ (applyBookingAction กับ firestore.rules) ชุดนี้ลองทุกสถานะ ทุกการกระทำ และทุกขอบของเวลา
   * แล้วเทียบว่าสองที่ตัดสินตรงกัน
   */
  it.each(states)('กติกาตัดสินตรงกับโค้ดของหน้าเว็บ: %s', async (_name, state) => {
    await openStaffSession(db, UID, 'owner-nan');
    const before = bookingIn(state);
    const moments = [START - 16, START - 15, START - 1, START, START + 14, START + 15, END - 1, END];
    const mismatches: string[] = [];
    await Promise.all(
      moments.flatMap((minute) =>
        attempts.flatMap(([action, type, effect]) =>
          [OWNER, CUSTOMER].map(async (actor) => {
            const expected = accepts(before, action, actor, minute) ? 'allowed' : 'denied';
            const actual = await attemptChange(before, { type, effect, actor, minute });
            if (actual !== expected) {
              mismatches.push(`${type} โดย ${actor.kind} นาทีที่ ${minute}: โค้ด ${expected} กติกา ${actual}`);
            }
          }),
        ),
      ),
    );
    expect(mismatches).toEqual([]);
  });

  it.each(states)('ชื่อเหตุการณ์ต้องตรงกับสิ่งที่เปลี่ยน: %s', async (_name, state) => {
    await openStaffSession(db, UID, 'owner-nan');
    const before = bookingIn(state);
    const resultOf = (effect: Partial<Booking>) => JSON.stringify({ ...before, ...effect });
    const effects: Partial<Booking>[] = [
      ...attempts.map(([, , effect]) => effect),
      // บันทึกเหตุการณ์โดยไม่เปลี่ยนอะไร และยกเลิกโดยยังกันห้องไว้
      {},
      { status: 'cancelled' },
    ];
    const accepted: string[] = [];
    await Promise.all(
      [...new Set(attempts.map(([, type]) => type))].flatMap((type) => {
        const legitimate = attempts.filter(([, own]) => own === type).map(([, , effect]) => resultOf(effect));
        return effects
          .filter((effect) => !legitimate.includes(resultOf(effect)))
          .map(async (effect) => {
            if ((await attemptChange(before, { type, effect })) === 'allowed') {
              accepted.push(`${type} ${JSON.stringify(effect)}`);
            }
          });
      }),
    );
    expect(accepted).toEqual([]);
  });

  it('พนักงานบันทึกผลตัดสินแทนเจ้าของร้านไม่ได้ แม้อ้างชื่อเจ้าของร้าน', async () => {
    const waiting = bookingIn({ needsOwnerDecision: true });
    const decision: Change = { type: 'owner_decided', effect: { needsOwnerDecision: false } };
    await openStaffSession(db, UID, 'staff-morning');
    expect(await attemptChange(waiting, { ...decision, actor: MORNING })).toBe('denied');
    expect(await attemptChange(waiting, { ...decision, actor: OWNER })).toBe('denied');
    await openStaffSession(db, UID, 'owner-nan');
    expect(await attemptChange(waiting, { ...decision, actor: OWNER })).toBe('allowed');
  });

  it('สิทธิ์ของพนักงานหมดอายุแล้ว เปลี่ยนสถานะไม่ได้', async () => {
    const confirmation: Change = { type: 'confirmed', effect: { status: 'confirmed' } };
    await openStaffSession(db, UID, 'owner-nan');
    expect(await attemptChange(bookingIn({}), confirmation)).toBe('allowed');
    await expireStaffSession(admin, UID, 'owner-nan');
    expect(await attemptChange(bookingIn({}), confirmation)).toBe('denied');
  });

  it('สถานะมัดจำต้องเป็นจริงหรือเท็จ และประวัติยาวได้ไม่เกิน 60 เหตุการณ์', async () => {
    await openStaffSession(db, UID, 'owner-nan');
    const depositReceived = 'yes' as unknown as boolean;
    expect(await attemptChange(bookingIn({}), { type: 'confirmed', effect: { status: 'confirmed', depositReceived } })).toBe('denied');

    const withHistory = (length: number) => {
      const pending = bookingIn({});
      return { ...pending, history: Array.from({ length }, () => pending.history[0]) };
    };
    const escalation: Change = { type: 'escalated', effect: { needsOwnerDecision: true } };
    expect(await attemptChange(withHistory(59), escalation)).toBe('allowed');
    expect(await attemptChange(withHistory(60), escalation)).toBe('denied');
  });
});

describe('พื้นที่ทดลอง', () => {
  it('ทุกเอกสารของการจองต้องมีวันหมดอายุไม่เกินที่กำหนด', async () => {
    const db = connectAs('tester');
    const createdAt = fromShopDateTime({ date: '2026-12-19', minute: 890 });
    const spec: BookingSpec = { space: createSandboxSpace(), uid: 'tester', date: '2026-12-20', createdAt };
    for (const expireAt of [FAR_FUTURE, undefined]) {
      await expectDenied(submitBooking(db, { ...spec, booking: { expireAt } }));
      await expectDenied(submitBooking(db, { ...spec, day: { expireAt } }));
      await expectDenied(submitBooking(db, { ...spec, codeDoc: { expireAt } }));
      await expectDenied(submitBooking(db, { ...spec, lookupDoc: { expireAt } }));
    }
    await expectAllowed(submitBooking(db, spec));
  });

  it('ข้อมูลตัวอย่างต้องอยู่ในกรอบที่กำหนด', async () => {
    const db = connectAs('tester');
    const space = createSandboxSpace();
    const refs = spaceRefs(db, space);
    const written = { sAt: serverTimestamp(), ...expiryFields(space, Date.now()) };
    const [sample] = createSeedBookings(fromShopDateTime({ date: '2026-12-19', minute: 890 }), businessRules, rooms);
    const table = { roomId: 'tab', date: '2026-12-19', taken: ['10:00'], lastOp: 'seed', lastBid: '', ...written };

    const documents: [DocumentReference, Data, Data[]][] = [
      [refs.marker, written, [{ note: 'ก' }, { sAt: LONG_AGO }, { expireAt: FAR_FUTURE }, { expireAt: undefined }]],
      [
        refs.booking('sample'),
        { ...toBookingDoc(sample, { space, ownerUid: '' }), seed: true, ...written },
        [
          { secret: 1 },
          { seed: false },
          { ownerUid: 'someone-else' },
          { code: 'SB-TOO-LONG' },
          { note: 'ก'.repeat(301) },
          { history: Array.from({ length: 11 }, () => ({ at: 1 })) },
        ],
      ],
      [
        refs.roomDay('tab', '2026-12-19'),
        table,
        [
          { lastOp: 'other' },
          { lastBid: 'someone-else' },
          { taken: ['08:00'] },
          { taken: ['10:00', '10:00'] },
          { sAt: LONG_AGO },
        ],
      ],
      [
        refs.lookup('sample'),
        { bid: 'sample', seed: true, expireAt: written.expireAt },
        [{ bid: 1 }, { note: 'ก' }, { expireAt: undefined }],
      ],
    ];
    for (const [target, valid, changes] of documents) {
      for (const change of changes) await expectDenied(setDoc(target, withChanges(valid, change)));
      await expectAllowed(setDoc(target, valid));
    }
    // ช่องที่กันไว้แล้วเอาออกด้วยตารางตัวอย่างฉบับใหม่ไม่ได้
    await expectDenied(setDoc(refs.roomDay('tab', '2026-12-19'), { ...table, taken: ['11:00'] }));
  });
});
