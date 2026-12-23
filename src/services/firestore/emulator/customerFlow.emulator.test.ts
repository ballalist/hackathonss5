import { collection, getDocs } from 'firebase/firestore';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Actor } from '../../../domain/types';
import { spaceRefs } from '../refs';
import {
  type Shop,
  bookingRequest,
  clearDatabase,
  closeConnections,
  connectAsAdmin,
  connectToNothing,
  minuteOf,
  openShop,
  until,
  untilReady,
} from './harness';

const CUSTOMER: Actor = { kind: 'customer' };

beforeEach(clearDatabase);
afterEach(closeConnections);

/** เอกสารจริงในฐานข้อมูลของร้าน */
async function storedBookings() {
  const snapshot = await getDocs(spaceRefs(connectAsAdmin(), 'main').bookings);
  return snapshot.docs.map((document) => document.data());
}

async function storedCells(): Promise<string[]> {
  const snapshot = await getDocs(spaceRefs(connectAsAdmin(), 'main').roomDays);
  return snapshot.docs.flatMap((document) => document.data().taken as string[]);
}

describe('ลูกค้าหลายคนใช้ข้อมูลจริงชุดเดียวกัน', () => {
  it('เปิดเว็บครั้งแรกได้ข้อมูลว่างของร้าน ไม่มีรายการตัวอย่าง', async () => {
    const shop = openShop('customer-a');
    await untilReady(shop);
    expect(shop.gateway.getView()).toMatchObject({ bookings: [], mine: [] });
  });

  it('จองจากเครื่องหนึ่ง อีกเครื่องเห็นว่าไม่ว่างทันที โดยไม่เห็นข้อมูลของผู้จอง', async () => {
    const a = openShop('customer-a');
    const b = openShop('customer-b');
    await Promise.all([untilReady(a), untilReady(b)]);

    const booking = await a.gateway.createBooking(bookingRequest(), CUSTOMER);
    expect(booking.status).toBe('pending');
    expect(a.gateway.getView().mine).toEqual([booking.id]);
    expect(a.bookings()).toEqual([booking]);

    await until(b, () => b.bookings().length === 1, 'อีกเครื่องเห็นช่วงที่ไม่ว่าง');
    const [busy] = b.bookings();
    expect(busy).toMatchObject({
      roomId: 'tab',
      date: booking.date,
      startMinute: booking.startMinute,
      endMinute: booking.endMinute,
      blocksAvailability: true,
    });
    expect(b.gateway.getView().mine).toEqual([]);
    const everythingSeen = JSON.stringify(b.gateway.getView());
    [booking.id, booking.customer.name, booking.customer.phone].forEach((secret) =>
      expect(everythingSeen).not.toContain(secret),
    );
  });

  it('จองทับ หรือเว้นเวลาเตรียมห้องไม่พอ ไม่ได้ แต่ช่วงถัดไปและห้องอื่นจองได้', async () => {
    const a = openShop('customer-a');
    const b = openShop('customer-b');
    await Promise.all([untilReady(a), untilReady(b)]);
    await a.gateway.createBooking(bookingRequest({ start: '10:00' }), CUSTOMER);

    for (const start of ['10:00', '10:30', '11:00', '09:00']) {
      await expect(b.gateway.createBooking(bookingRequest({ start }), CUSTOMER)).rejects.toMatchObject({
        kind: 'conflict',
      });
    }
    await b.gateway.createBooking(bookingRequest({ start: '11:30' }), CUSTOMER);
    await b.gateway.createBooking(bookingRequest({ start: '10:00', roomId: 'shift' }), CUSTOMER);
    expect(await storedBookings()).toHaveLength(3);
  });

  it('ห้าคนส่งคำขอช่วงเดียวกันพร้อมกัน ได้ห้องคนเดียว และฐานข้อมูลมีรายการเดียว', async () => {
    const shops = ['a', 'b', 'c', 'd', 'e'].map((name) => openShop(`customer-${name}`));
    await Promise.all(shops.map(untilReady));

    const outcomes = await Promise.allSettled(
      shops.map((shop) => shop.gateway.createBooking(bookingRequest({ start: '13:00' }), CUSTOMER)),
    );
    const failures = outcomes.filter((outcome) => outcome.status === 'rejected');
    expect(failures).toHaveLength(4);
    failures.forEach((failure) => expect(failure.reason).toMatchObject({ kind: 'conflict' }));

    expect(await storedBookings()).toHaveLength(1);
    expect(await storedCells()).toEqual(['13:00', '13:15', '13:30', '13:45', '14:00']);
  });

  it('ห้าคนจองห้องเดียวกันคนละช่วงพร้อมกัน ได้ห้องครบทุกคน', async () => {
    const starts = ['09:00', '10:30', '12:00', '13:30', '15:00'];
    const shops = starts.map((start) => openShop(`customer-${start}`));
    await Promise.all(shops.map(untilReady));

    const outcomes = await Promise.allSettled(
      shops.map((shop, index) => shop.gateway.createBooking(bookingRequest({ start: starts[index] }), CUSTOMER)),
    );
    expect(outcomes.filter((outcome) => outcome.status === 'rejected')).toEqual([]);
    expect(await storedBookings()).toHaveLength(starts.length);
  });

  it('คำขอที่ซ้อนกันบางส่วนจำนวนมากพร้อมกัน ไม่มีรายการที่บันทึกแล้วขัดกันเอง', async () => {
    const shops = Array.from({ length: 6 }, (_, index) => openShop(`customer-${index}`));
    await Promise.all(shops.map(untilReady));
    const starts = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '12:30', '13:00', '13:30', '14:00', '14:30'];

    await Promise.allSettled(
      starts.map((start, index) =>
        shops[index % shops.length].gateway.createBooking(bookingRequest({ start, durationMinutes: 90 }), CUSTOMER),
      ),
    );

    const stored = (await storedBookings())
      .map((booking) => [booking.startMinute as number, booking.endMinute as number])
      .sort((x, y) => x[0] - y[0]);
    expect(stored.length).toBeGreaterThan(1);
    stored.slice(1).forEach(([start], index) => expect(start).toBeGreaterThanOrEqual(stored[index][1] + 15));
    const cells = await storedCells();
    expect(new Set(cells).size).toBe(cells.length);
  });

  it('ปิดแล้วเปิดเว็บใหม่ รายการของตัวเองยังอยู่', async () => {
    const before = openShop('customer-a');
    await untilReady(before);
    const booking = await before.gateway.createBooking(bookingRequest(), CUSTOMER);
    before.gateway.close();

    const after = openShop('customer-a');
    await untilReady(after);
    expect(after.gateway.getView().mine).toEqual([booking.id]);
    expect(after.find(booking.id)).toEqual(booking);

    await after.gateway.reload();
    expect(after.find(booking.id)).toEqual(booking);
  });
});

describe('ยกเลิกและคืนห้อง', () => {
  it('ยกเลิกแล้วช่วงนั้นว่างทันทีสำหรับคนอื่น และการยกเลิกซ้ำถูกปฏิเสธ', async () => {
    const a = openShop('customer-a');
    const b = openShop('customer-b');
    await Promise.all([untilReady(a), untilReady(b)]);
    const booking = await a.gateway.createBooking(bookingRequest(), CUSTOMER);
    await until(b, () => b.bookings().length === 1, 'เห็นช่วงที่ไม่ว่าง');

    const cancelled = await a.gateway.applyAction(booking.id, { type: 'cancel', reason: 'ทดสอบ' }, 1, CUSTOMER);
    expect(cancelled).toMatchObject({ status: 'cancelled', blocksAvailability: false, revision: 2 });
    expect(await storedCells()).toEqual([]);

    await until(b, () => b.bookings().length === 0, 'ช่วงนั้นกลับมาว่าง');
    await b.gateway.createBooking(bookingRequest(), CUSTOMER);
    await expect(
      a.gateway.applyAction(booking.id, { type: 'cancel', reason: '' }, 2, CUSTOMER),
    ).rejects.toMatchObject({ kind: 'not_allowed' });
  });

  it('ยกเลิกรายการหนึ่งพร้อมกับที่คนอื่นจองอีกช่วงของห้องและวันเดียวกัน สำเร็จทั้งคู่', async () => {
    const shops = ['a', 'b', 'c'].map((name) => openShop(`customer-${name}`));
    await Promise.all(shops.map(untilReady));
    const [a, b, c] = shops;
    const booking = await a.gateway.createBooking(bookingRequest({ start: '09:00' }), CUSTOMER);

    await Promise.all([
      a.gateway.applyAction(booking.id, { type: 'cancel', reason: '' }, 1, CUSTOMER),
      b.gateway.createBooking(bookingRequest({ start: '13:00' }), CUSTOMER),
      c.gateway.createBooking(bookingRequest({ start: '16:00' }), CUSTOMER),
    ]);
    expect((await storedCells()).sort()).toEqual([
      '13:00', '13:15', '13:30', '13:45', '14:00', '16:00', '16:15', '16:30', '16:45', '17:00',
    ]);
  });
});

describe('ค้นหาด้วยรหัสการจองกับเบอร์โทร', () => {
  let owner: Shop;
  let other: Shop;
  let code: string;

  beforeEach(async () => {
    owner = openShop('customer-a');
    other = openShop('customer-b');
    await Promise.all([untilReady(owner), untilReady(other)]);
    code = (await owner.gateway.createBooking(bookingRequest({ phone: '081-234-5678' }), CUSTOMER)).id;
  });

  it('ต้องตรงทั้งรหัสและเบอร์โทร', async () => {
    expect(await other.gateway.findByCodeAndPhone(code, '0800000000')).toBeNull();
    expect(await other.gateway.findByCodeAndPhone('SB-ZZZZ', '0812345678')).toBeNull();
    expect(other.gateway.getView().mine).toEqual([]);
  });

  it('พบแล้วติดตามและยกเลิกจากเครื่องนั้นได้ และเครื่องที่จองเห็นการยกเลิกเอง', async () => {
    const found = await other.gateway.findByCodeAndPhone(` ${code.toLowerCase()} `, '081 234 5678');
    expect(found?.id).toBe(code);
    expect(other.gateway.getView().mine).toEqual([code]);
    expect(other.bookings()).toHaveLength(1);

    await other.gateway.applyAction(code, { type: 'cancel', reason: 'เปลี่ยนแผน' }, 1, CUSTOMER);
    await until(owner, () => owner.find(code)?.status === 'cancelled', 'เครื่องที่จองเห็นว่ายกเลิกแล้ว');

    await expect(
      owner.gateway.applyAction(code, { type: 'cancel', reason: '' }, 1, CUSTOMER),
    ).rejects.toMatchObject({ kind: 'stale' });
  });

  it('เปิดเว็บใหม่ รายการที่เคยค้นพบยังอยู่ และค้นซ้ำได้', async () => {
    await other.gateway.findByCodeAndPhone(code, '0812345678');
    other.gateway.close();
    const again = openShop('customer-b');
    await untilReady(again);
    expect(again.gateway.getView().mine).toEqual([code]);
    expect((await again.gateway.findByCodeAndPhone(code, '0812345678'))?.id).toBe(code);
  });
});

describe('รหัสการจองไม่ซ้ำกัน', () => {
  /** ตัวสุ่มที่ให้รหัส SB-AAAA ในการสุ่ม repeats ครั้งแรก แล้วจึงให้รหัสอื่น */
  function randomStartingWith(repeats: number): () => number {
    let calls = 0;
    return () => {
      calls += 1;
      return calls <= repeats * 4 ? 0 : 0.5;
    };
  }

  it('สุ่มได้รหัสที่มีผู้ใช้แล้ว ระบบสุ่มใหม่ให้เอง', async () => {
    const a = openShop('customer-a', { random: randomStartingWith(1) });
    const b = openShop('customer-b', { random: randomStartingWith(2) });
    await Promise.all([untilReady(a), untilReady(b)]);
    expect((await a.gateway.createBooking(bookingRequest({ start: '09:00' }), CUSTOMER)).id).toBe('SB-AAAA');
    expect((await b.gateway.createBooking(bookingRequest({ start: '13:00' }), CUSTOMER)).id).not.toBe('SB-AAAA');
    expect(await storedBookings()).toHaveLength(2);
  });

  it('สุ่มได้แต่รหัสซ้ำทุกครั้ง แจ้งว่าบันทึกไม่ได้ และไม่กันห้องไว้', async () => {
    const a = openShop('customer-a', { random: () => 0 });
    await untilReady(a);
    await a.gateway.createBooking(bookingRequest({ start: '09:00' }), CUSTOMER);
    await expect(a.gateway.createBooking(bookingRequest({ start: '13:00' }), CUSTOMER)).rejects.toMatchObject({
      kind: 'not_allowed',
    });
    expect(await storedCells()).toHaveLength(5);
  });
});

describe('ต่อฐานข้อมูลไม่ได้', () => {
  it('แจ้งว่าโหลดไม่สำเร็จ ไม่แสดงห้องว่างจากข้อมูลที่ไม่ครบ', async () => {
    const shop = openShop('customer-a', { db: connectToNothing('customer-a'), loadTimeoutMs: 1_500 });
    await until(shop, () => shop.gateway.getView().loadState === 'error', 'แจ้งว่าโหลดไม่สำเร็จ');
    expect(shop.gateway.getView()).toMatchObject({ bookings: [], mine: null });
    expect(shop.gateway.getView().loadError).not.toBe('');
  });
});

describe('ข้อมูลที่เก็บจริง', () => {
  it('ไม่มีวันหมดอายุ และเก็บเวลาที่ฐานข้อมูลเป็นผู้บันทึก', async () => {
    const shop = openShop('customer-a');
    await untilReady(shop);
    const booking = await shop.gateway.createBooking(bookingRequest({ start: '09:00', durationMinutes: 240 }), CUSTOMER);
    const [stored] = await storedBookings();
    expect(stored).toMatchObject({
      code: booking.id,
      ownerUid: 'customer-a',
      startMinute: minuteOf('09:00'),
      endMinute: minuteOf('13:00'),
      customer: { name: 'คุณทดสอบ', phone: '0800000001', lineName: '' },
    });
    expect(stored.expireAt).toBeUndefined();
    expect(Math.abs(stored.sAt.toMillis() - Date.now())).toBeLessThan(60_000);

    const spaces = await getDocs(collection(connectAsAdmin(), 'spaces'));
    expect(spaces.docs).toHaveLength(0);
  });
});
