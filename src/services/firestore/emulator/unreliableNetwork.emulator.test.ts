import { disableNetwork, enableNetwork, getDocs } from 'firebase/firestore';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BookingAction } from '../../../domain/bookingStatus';
import type { Actor, Booking } from '../../../domain/types';
import { ApiError, delay } from '../../apiError';
import { spaceRefs } from '../refs';
import {
  type Shop,
  bookingRequest,
  clearDatabase,
  closeConnections,
  connectAsAdmin,
  openShop,
  until,
  untilReady,
} from './harness';
import {
  NO_ANSWER_MS,
  breakNextCommits,
  commitsReceived,
  restoreNetwork,
  setNetworkDown,
  setReadDelay,
} from './unreliableNetwork';

const CUSTOMER: Actor = { kind: 'customer' };
const MORNING: Actor = { kind: 'staff', staffId: 'staff-morning' };
const CONFIRM: BookingAction = { type: 'confirm', depositReceived: true, note: '' };
/** รอผลการบันทึกสั้นกว่าเว็บจริง แต่ยาวพอให้ตัวจำลองบนเครื่องที่ช้าทำงานทัน และสั้นกว่าเวลาที่ SDK เลิกรอเอง */
const IMPATIENT = { saveTimeoutMs: 2_000 };

beforeEach(clearDatabase);
afterEach(async () => {
  restoreNetwork();
  await closeConnections();
});

async function storedBookings() {
  const snapshot = await getDocs(spaceRefs(connectAsAdmin(), 'main').bookings);
  return snapshot.docs.map((document) => document.data());
}

async function storedCells(): Promise<string[]> {
  const snapshot = await getDocs(spaceRefs(connectAsAdmin(), 'main').roomDays);
  return snapshot.docs.flatMap((document) => document.data().taken as string[]);
}

async function openReadyShop(uid: string, options?: Parameters<typeof openShop>[1]): Promise<Shop> {
  const shop = openShop(uid, options);
  await untilReady(shop);
  return shop;
}

/**
 * ส่งคำขอจองที่ฐานข้อมูลบันทึกแล้ว แต่การเชื่อมต่อขาดจนหน้าจอไม่รู้ผล คืนรหัสของรายการที่ยังไม่รู้ผล
 * หน้าจอหยุดรับข้อมูลจากฐานข้อมูลด้วย จึงไม่รู้จากทางอื่น และเครือข่ายกลับมาแล้วเมื่อทำเสร็จ
 */
async function createWithoutAnswer(shop: Shop): Promise<string> {
  await disableNetwork(shop.db);
  const sent = breakNextCommits('reply-lost');
  const attempt = shop.gateway.createBooking(bookingRequest(), CUSTOMER).catch((error: unknown) => error);
  await sent;
  setNetworkDown(true);
  const error = await attempt;
  setNetworkDown(false);
  if (!(error instanceof ApiError) || !error.unconfirmed) throw new Error(`ควรได้คำตอบว่ายังไม่รู้ผล แต่ได้ ${String(error)}`);
  expect(error.kind).toBe('unconfirmed');
  return error.unconfirmed.id;
}

/** ลูกค้าส่งคำขอไว้หนึ่งรายการ และพนักงานเปิดหน้ารายการอยู่ */
async function openShopWithRequest(): Promise<{ customer: Shop; staff: Shop; booking: Booking }> {
  const customer = await openReadyShop('customer-a');
  const staff = await openReadyShop('staff');
  const booking = await customer.gateway.createBooking(bookingRequest(), CUSTOMER);
  await staff.signIn('staff-morning');
  await until(staff, () => staff.find(booking.id) !== undefined, 'พนักงานเห็นคำขอ');
  return { customer, staff, booking };
}

describe('ฐานข้อมูลบันทึกแล้ว แต่คำตอบหายระหว่างทาง', () => {
  it('ลูกค้าได้รหัสของรายการที่บันทึกไว้ ไม่ถูกบอกว่ามีคนจองตัดหน้า และไม่มีรายการซ้ำ', async () => {
    const shop = await openReadyShop('customer-a');
    void breakNextCommits('reply-lost');
    const booking = await shop.gateway.createBooking(bookingRequest(), CUSTOMER);

    expect(commitsReceived()).toBe(1);
    expect(await storedBookings()).toMatchObject([{ code: booking.id, status: 'pending' }]);
    expect(shop.gateway.getView().mine).toEqual([booking.id]);
  });

  it('พนักงานยืนยันสำเร็จ ไม่ถูกบอกว่ารายการเพิ่งถูกแก้จากอีกหน้าจอ', async () => {
    const { staff, booking } = await openShopWithRequest();
    void breakNextCommits('reply-lost');
    const confirmed = await staff.gateway.applyAction(booking.id, CONFIRM, booking.revision, MORNING);

    expect(commitsReceived()).toBe(1);
    expect(confirmed).toMatchObject({ status: 'confirmed', revision: 2 });
    expect(await storedBookings()).toMatchObject([{ status: 'confirmed', revision: 2 }]);
    expect(staff.find(booking.id)?.status).toBe('confirmed');
  });

  it('ลูกค้ายกเลิกสำเร็จครั้งเดียว และห้องกลับมาว่าง', async () => {
    const { customer, booking } = await openShopWithRequest();
    void breakNextCommits('reply-lost');
    const cancelled = await customer.gateway.applyAction(booking.id, { type: 'cancel', reason: '' }, 1, CUSTOMER);

    expect(commitsReceived()).toBe(1);
    expect(cancelled).toMatchObject({ status: 'cancelled', revision: 2 });
    expect(await storedCells()).toEqual([]);
  });
});

describe('คำขอไปไม่ถึงฐานข้อมูล แล้วมีคนอื่นทำรายการไปก่อนที่ระบบจะส่งใหม่', () => {
  it('ห้องถูกคนอื่นจองไปแล้ว: แจ้งว่าไม่ว่าง ไม่นับการจองของคนอื่นเป็นของตัวเอง', async () => {
    const a = await openReadyShop('customer-a');
    const b = await openReadyShop('customer-b');
    const requestLost = breakNextCommits('request-lost');
    const attempt = a.gateway.createBooking(bookingRequest(), CUSTOMER);
    const outcome = expect(attempt).rejects.toMatchObject({ kind: 'conflict' });
    await requestLost;
    const winner = await b.gateway.createBooking(bookingRequest(), CUSTOMER);

    await outcome;
    expect(await storedBookings()).toMatchObject([{ code: winner.id }]);
    expect(a.gateway.getView().mine).toEqual([]);
  });

  it('รายการถูกคนอื่นแก้ไปแล้ว: แจ้งให้ตรวจข้อมูลล่าสุด ไม่ถือว่าบันทึกสำเร็จ', async () => {
    const { customer, staff, booking } = await openShopWithRequest();
    const requestLost = breakNextCommits('request-lost');
    const attempt = staff.gateway.applyAction(booking.id, CONFIRM, booking.revision, MORNING);
    const outcome = expect(attempt).rejects.toMatchObject({ kind: 'stale' });
    await requestLost;
    await customer.gateway.applyAction(booking.id, { type: 'cancel', reason: '' }, 1, CUSTOMER);

    await outcome;
    expect(await storedBookings()).toMatchObject([{ status: 'cancelled', revision: 2 }]);
  });
});

describe('การเชื่อมต่อขาดนานจนต้องบอกผู้ใช้', () => {
  it('ยังไม่ได้ส่งอะไรออกไป: บอกได้แน่ว่าไม่สำเร็จ', async () => {
    const shop = await openReadyShop('customer-a', IMPATIENT);
    setNetworkDown(true);
    await expect(shop.gateway.createBooking(bookingRequest(), CUSTOMER)).rejects.toMatchObject({
      kind: 'network',
      unconfirmed: null,
    });
    expect(await storedBookings()).toEqual([]);
  });

  it('บอกว่าไม่สำเร็จไปแล้ว: คำตอบของการอ่านที่มาถึงทีหลังไม่ทำให้บันทึกตามหลัง', async () => {
    const shop = await openReadyShop('customer-a', IMPATIENT);
    setReadDelay(IMPATIENT.saveTimeoutMs);
    await expect(shop.gateway.createBooking(bookingRequest(), CUSTOMER)).rejects.toMatchObject({ kind: 'network' });
    await delay(3 * IMPATIENT.saveTimeoutMs);
    expect(await storedBookings()).toEqual([]);
  });

  it('ส่งไปแล้วและบันทึกแล้ว: บอกว่ายังไม่รู้ผลพร้อมรหัส กดส่งคำขอเดิมอีกครั้งได้รายการเดิม', async () => {
    const shop = await openReadyShop('customer-a', IMPATIENT);
    const code = await createWithoutAnswer(shop);
    expect(await storedBookings()).toMatchObject([{ code, status: 'pending' }]);

    const again = await shop.gateway.createBooking(bookingRequest(), CUSTOMER);
    expect(again.id).toBe(code);
    expect(await storedBookings()).toHaveLength(1);
  });

  it('รายการที่ยังไม่รู้ผลมาถึงหน้าจอเองเมื่อเชื่อมต่อได้ และกดส่งซ้ำไม่ถูกบอกว่าห้องไม่ว่าง', async () => {
    const shop = await openReadyShop('customer-a', IMPATIENT);
    const code = await createWithoutAnswer(shop);
    expect(shop.find(code)).toBeUndefined();

    await enableNetwork(shop.db);
    await until(shop, () => shop.find(code) !== undefined, 'รายการที่ยังไม่รู้ผลมาถึงหน้าจอ');
    expect((await shop.gateway.createBooking(bookingRequest(), CUSTOMER)).id).toBe(code);
    expect(await storedBookings()).toHaveLength(1);
  });

  it('รู้ผลทีหลังแล้วยกเลิก: จองช่วงเดิมด้วยข้อมูลเดิมได้รายการใหม่ ไม่ใช่รายการที่ยกเลิกไป', async () => {
    const shop = await openReadyShop('customer-a', IMPATIENT);
    const code = await createWithoutAnswer(shop);
    await enableNetwork(shop.db);
    await until(shop, () => shop.find(code) !== undefined, 'รายการที่ยังไม่รู้ผลมาถึงหน้าจอ');
    await shop.gateway.applyAction(code, { type: 'cancel', reason: '' }, 1, CUSTOMER);

    const again = await shop.gateway.createBooking(bookingRequest(), CUSTOMER);
    expect(again.status).toBe('pending');
    expect(again.id).not.toBe(code);
    expect(await storedBookings()).toHaveLength(2);
  });

  it('คำขอเงียบหาย: แจ้งผู้ใช้โดยไม่รอจน SDK เลิกรอ และกดส่งอีกครั้งได้รายการเดียว', async () => {
    const shop = await openReadyShop('customer-a', IMPATIENT);
    void breakNextCommits('no-answer');
    await expect(shop.gateway.createBooking(bookingRequest(), CUSTOMER)).rejects.toMatchObject({
      kind: 'unconfirmed',
    });
    expect(await storedBookings()).toEqual([]);

    const booking = await shop.gateway.createBooking(bookingRequest(), CUSTOMER);
    expect(await storedBookings()).toMatchObject([{ code: booking.id }]);
  });

  it('แจ้งผู้ใช้ไปแล้วว่าไม่รู้ผล: รอบที่ SDK ส่งใหม่เองหลังจากนั้นไม่บันทึกตามหลัง', async () => {
    const shop = await openReadyShop('customer-a', IMPATIENT);
    void breakNextCommits('no-answer');
    await expect(shop.gateway.createBooking(bookingRequest(), CUSTOMER)).rejects.toMatchObject({
      kind: 'unconfirmed',
    });
    // SDK รู้ว่าคำขอเงียบหาย แล้วเริ่มรอบใหม่เองภายใน 1.5 วินาที
    await delay(NO_ANSWER_MS - IMPATIENT.saveTimeoutMs + 2_000);
    expect(commitsReceived()).toBe(0);
    expect(await storedBookings()).toEqual([]);
  });

  it('พนักงานกดยืนยันซ้ำหลังไม่รู้ผล: สำเร็จ และประวัติมีเหตุการณ์เดียว', async () => {
    const { staff, booking } = await openShopWithRequest();
    staff.gateway.close();
    const slow = await openReadyShop('staff', IMPATIENT);
    await slow.signIn('staff-morning');
    await disableNetwork(slow.db);
    const saved = breakNextCommits('reply-lost');
    const attempt = slow.gateway.applyAction(booking.id, CONFIRM, booking.revision, MORNING);
    const outcome = expect(attempt).rejects.toMatchObject({ kind: 'unconfirmed' });
    await saved;
    setNetworkDown(true);
    await outcome;

    setNetworkDown(false);
    const confirmed = await slow.gateway.applyAction(booking.id, CONFIRM, booking.revision, MORNING);
    expect(confirmed).toMatchObject({ status: 'confirmed', revision: 2 });
    const [stored] = await storedBookings();
    expect(stored).toMatchObject({ status: 'confirmed', revision: 2 });
    expect(stored.history).toHaveLength(2);
  });
});

describe('หน้าจอที่ขาดการเชื่อมต่อหลังโหลดแล้ว', () => {
  it('บอกว่าข้อมูลอาจไม่ล่าสุดแทนการแสดงห้องว่างเงียบ ๆ แล้วอัปเดตเองเมื่อเชื่อมต่อได้', async () => {
    const a = await openReadyShop('customer-a');
    const b = await openReadyShop('customer-b');
    expect(a.gateway.getView().isStale).toBe(false);

    await disableNetwork(a.db);
    await until(a, () => a.gateway.getView().isStale, 'รู้ว่าขาดการเชื่อมต่อ');
    await b.gateway.createBooking(bookingRequest(), CUSTOMER);
    expect(a.gateway.getView()).toMatchObject({ loadState: 'ready', bookings: [] });

    await enableNetwork(a.db);
    await until(a, () => !a.gateway.getView().isStale && a.bookings().length === 1, 'ได้ข้อมูลล่าสุดหลังเชื่อมต่อ');
  });
});
