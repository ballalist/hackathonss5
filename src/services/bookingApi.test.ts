import { describe, expect, it } from 'vitest';
import { rooms } from '../data/rooms';
import { staffMembers } from '../data/staff';
import { businessRules as rules } from '../domain/businessRules';
import type { BookingRequestInput } from '../domain/bookingValidation';
import type { Actor } from '../domain/types';
import { atMs, makeBooking, minutes } from '../testing/fixtures';
import { ApiError, BookingApi, type DemoFlag } from './bookingApi';
import { BookingRepository } from './bookingRepository';
import { MemoryStorage } from './storage';

const NOW_MS = atMs('2026-12-18', '10:00');
const customer: Actor = { kind: 'customer' };
const morningStaff: Actor = { kind: 'staff', staffId: 'staff-morning' };
const owner: Actor = { kind: 'staff', staffId: 'owner-nan' };

function setup(seed = [] as ReturnType<typeof makeBooking>[]) {
  const flags = new Set<DemoFlag>();
  const repository = new BookingRepository(new MemoryStorage(), () => seed);
  const api = new BookingApi({
    repository,
    rooms,
    staff: staffMembers,
    rules,
    clock: () => NOW_MS,
    latencyMs: 0,
    demo: { consume: (flag) => flags.delete(flag) },
  });
  return { api, repository, flags };
}

function request(overrides: Partial<BookingRequestInput> = {}): BookingRequestInput {
  return {
    roomId: 'shift',
    selection: { date: '2026-12-19', startMinute: minutes('13:00'), durationMinutes: 120 },
    attendeeCount: 4,
    customer: { name: 'คุณกานต์', phone: '081-234-5678', lineName: 'karn' },
    note: '',
    channel: 'web',
    ...overrides,
  };
}

async function expectApiError(promise: Promise<unknown>, kind: ApiError['kind']): Promise<ApiError> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(ApiError);
  expect((error as ApiError).kind).toBe(kind);
  return error as ApiError;
}

describe('BookingApi.createBooking', () => {
  it('คำขอจากเว็บถูกบันทึกเป็นรอยืนยัน กันห้องทันที และคิดราคากับมัดจำ', async () => {
    const { api } = setup();
    const booking = await api.createBooking(request(), customer);
    expect(booking.status).toBe('pending');
    expect(booking.blocksAvailability).toBe(true);
    expect(booking.totalPrice).toBe(600);
    expect(booking.depositAmount).toBe(300);
    expect(booking.customer.phone).toBe('0812345678');
    expect(booking.id).toMatch(/^SB-[A-Z2-9]{4}$/);
    expect(await api.listBookings()).toHaveLength(1);
  });

  it('คำขอที่สองในห้องและเวลาเดียวกันถูกปฏิเสธว่าเวลาชน', async () => {
    const { api } = setup();
    await api.createBooking(request(), customer);
    const error = await expectApiError(api.createBooking(request(), customer), 'conflict');
    expect(error.issues.map((item) => item.code)).toContain('room_conflict');
    expect(await api.listBookings()).toHaveLength(1);
  });

  it('กันจองซ้อนตอนบันทึก แม้หน้าจอเห็นว่าห้องว่างตอนเลือก', async () => {
    const { api, flags } = setup();
    flags.add('raceOnNextCreate');
    await expectApiError(api.createBooking(request(), customer), 'conflict');

    const stored = await api.listBookings();
    const blocking = stored.filter((item) => item.blocksAvailability);
    expect(blocking).toHaveLength(1);
    expect(blocking[0].customer.name).toContain('จำลอง');
  });

  it('คำขอที่ผิดกติกาไม่ทำให้เกิดรายการจำลองค้างไว้ และตัวจำลองยังรอคำขอถัดไป', async () => {
    const { api, flags } = setup();
    flags.add('raceOnNextCreate');
    const closedDay = request({ selection: { date: '2026-12-21', startMinute: minutes('13:00'), durationMinutes: 120 } });
    await expectApiError(api.createBooking(closedDay, customer), 'validation');
    expect(await api.listBookings()).toHaveLength(0);
    expect(flags.has('raceOnNextCreate')).toBe(true);
  });

  it('ตรวจกติกาซ้ำที่ชั้นข้อมูล ไม่เชื่อค่าที่ส่งมาจากหน้าจอ', async () => {
    const { api } = setup();
    const closedDay = request({ selection: { date: '2026-12-21', startMinute: minutes('13:00'), durationMinutes: 120 } });
    const error = await expectApiError(api.createBooking(closedDay, customer), 'validation');
    expect(error.issues.map((item) => item.code)).toEqual(['date_closed']);
  });

  it('พนักงานบันทึกและยืนยันพร้อมกันได้ แต่ลูกค้าทำไม่ได้', async () => {
    const { api } = setup();
    const lineBooking = await api.createBooking(request({ channel: 'line' }), morningStaff, {
      confirmImmediately: true,
      depositReceived: true,
    });
    expect(lineBooking.status).toBe('confirmed');
    expect(lineBooking.history.map((event) => event.type)).toEqual(['created', 'confirmed']);

    const later = request({ selection: { date: '2026-12-19', startMinute: minutes('16:00'), durationMinutes: 60 } });
    await expectApiError(api.createBooking(later, customer, { confirmImmediately: true }), 'not_allowed');
  });

  it('ช่องทางต้องตรงกับผู้บันทึก และผู้บันทึกต้องเป็นพนักงานที่ระบบรู้จัก', async () => {
    const { api } = setup();
    await expectApiError(api.createBooking(request({ channel: 'line' }), customer), 'not_allowed');
    await expectApiError(api.createBooking(request({ channel: 'web' }), morningStaff), 'not_allowed');
    await expectApiError(
      api.createBooking(request({ channel: 'walk_in' }), { kind: 'staff', staffId: 'ไม่มีในระบบ' }),
      'not_allowed',
    );
    expect(await api.listBookings()).toHaveLength(0);
  });

  it('แจ้งข้อผิดพลาดเครือข่ายหนึ่งครั้ง แล้วลองใหม่สำเร็จ', async () => {
    const { api, flags } = setup();
    flags.add('failNextRequest');
    await expectApiError(api.createBooking(request(), customer), 'network');
    const booking = await api.createBooking(request(), customer);
    expect(booking.status).toBe('pending');
  });
});

describe('BookingApi.applyAction', () => {
  it('ปฏิเสธการแก้ไขจากข้อมูลที่ไม่ใช่ฉบับล่าสุด', async () => {
    const { api } = setup([makeBooking()]);
    const action = { type: 'confirm', depositReceived: true, note: '' } as const;
    const confirmed = await api.applyAction('SB-TEST', action, 1, morningStaff);
    expect(confirmed.revision).toBe(2);

    await expectApiError(api.applyAction('SB-TEST', { type: 'cancel', reason: 'ทดสอบ' }, 1, morningStaff), 'stale');
    expect((await api.listBookings())[0].status).toBe('confirmed');
  });

  it('เฉพาะเจ้าของร้านที่บันทึกผลตัดสินได้', async () => {
    const { api } = setup([makeBooking({ needsOwnerDecision: true })]);
    const action = { type: 'owner_decide', note: 'รับจองได้' } as const;
    await expectApiError(api.applyAction('SB-TEST', action, 1, morningStaff), 'not_allowed');
    const decided = await api.applyAction('SB-TEST', action, 1, owner);
    expect(decided.needsOwnerDecision).toBe(false);
  });

  it('ลูกค้ายกเลิกได้ แต่ยืนยันเองไม่ได้', async () => {
    const { api } = setup([makeBooking()]);
    await expectApiError(
      api.applyAction('SB-TEST', { type: 'confirm', depositReceived: false, note: '' }, 1, customer),
      'not_allowed',
    );
    const cancelled = await api.applyAction('SB-TEST', { type: 'cancel', reason: '' }, 1, customer);
    expect(cancelled.status).toBe('cancelled');
  });

  it('ไม่มาตามนัดที่ยังกันห้องไว้: ห้องยังจองทับไม่ได้จนกว่าพนักงานจะปล่อยห้อง', async () => {
    const tomorrowSlot = { date: '2026-12-19', startMinute: minutes('10:00'), endMinute: minutes('12:00') };
    const { api } = setup([makeBooking({ status: 'no_show', blocksAvailability: true, ...tomorrowSlot })]);
    const sameSlot = request({ selection: { date: '2026-12-19', startMinute: minutes('10:00'), durationMinutes: 120 } });

    await expectApiError(api.createBooking(sameSlot, customer), 'conflict');
    // เวลาทดสอบคือวันก่อนหน้า จึงยังอยู่ก่อนเวลาสิ้นสุดของรายการ: ปล่อยห้องได้
    const released = await api.applyAction('SB-TEST', { type: 'release_room', note: '' }, 1, morningStaff);
    expect(released.blocksAvailability).toBe(false);
    expect((await api.createBooking(sameSlot, customer)).status).toBe('pending');
  });

  it('หลังยกเลิก ห้องกลับมาจองได้', async () => {
    const { api } = setup([makeBooking()]);
    const sameSlot = request({
      selection: { date: '2026-12-19', startMinute: minutes('10:00'), durationMinutes: 120 },
    });
    await expectApiError(api.createBooking(sameSlot, customer), 'conflict');
    await api.applyAction('SB-TEST', { type: 'cancel', reason: 'ลูกค้าแจ้งยกเลิก' }, 1, morningStaff);
    const rebooked = await api.createBooking(sameSlot, customer);
    expect(rebooked.status).toBe('pending');
  });
});

describe('BookingApi.findByCodeAndPhone', () => {
  it('ต้องตรงทั้งรหัสและเบอร์โทร', async () => {
    const { api } = setup([makeBooking()]);
    expect(await api.findByCodeAndPhone(' sb-test ', '081 234 5678')).not.toBeNull();
    expect(await api.findByCodeAndPhone('SB-TEST', '0899999999')).toBeNull();
    expect(await api.findByCodeAndPhone('SB-NONE', '0812345678')).toBeNull();
  });
});
