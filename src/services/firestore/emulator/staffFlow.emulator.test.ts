import { deleteDoc, doc, getDocs } from 'firebase/firestore';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { demoStaffAccounts } from '../../../data/staffAccounts';
import { fromShopDateTime } from '../../../domain/time';
import type { Actor } from '../../../domain/types';
import { createSandboxSpace } from '../bookingDoc';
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

const CUSTOMER: Actor = { kind: 'customer' };
const MORNING: Actor = { kind: 'staff', staffId: 'staff-morning' };
const OWNER: Actor = { kind: 'staff', staffId: 'owner-nan' };

/** วันเสาร์ 14:50 เวลาเดียวกับที่ชุดทดสอบหน้าจอใช้ */
const TODAY = '2026-12-19';
const TOMORROW = '2026-12-20';
const simulatedClock = () => fromShopDateTime({ date: TODAY, minute: 14 * 60 + 50 });
const SAMPLE_COUNT = 18;

let space: string;

function openSandbox(uid: string): Shop {
  return openShop(uid, { space, clock: simulatedClock });
}

function revisionOf(shop: Shop, code: string): number {
  const booking = shop.find(code);
  if (!booking) throw new Error(`หน้าจอไม่เห็นรายการ ${code}`);
  return booking.revision;
}

beforeEach(async () => {
  await clearDatabase();
  space = createSandboxSpace();
});
afterEach(closeConnections);

describe('พื้นที่ทดลอง', () => {
  it('เปิดครั้งแรกได้ข้อมูลตัวอย่างครบชุด เปิดพร้อมกันสองแท็บก็ไม่ซ้ำ', async () => {
    const tabs = [openSandbox('tester'), openSandbox('tester')];
    await Promise.all(tabs.map(untilReady));
    await tabs[0].signIn('staff-morning');
    expect(tabs[0].bookings()).toHaveLength(SAMPLE_COUNT);

    const stored = await getDocs(spaceRefs(connectAsAdmin(), space).bookings);
    expect(stored.docs).toHaveLength(SAMPLE_COUNT);
    stored.docs.forEach((document) => expect(document.data().expireAt.toMillis()).toBeGreaterThan(Date.now()));
  });

  it('ลูกค้าเห็นช่วงที่ไม่ว่างของข้อมูลตัวอย่าง โดยไม่มีข้อมูลของผู้จอง', async () => {
    const shop = openSandbox('tester');
    await untilReady(shop);
    expect(shop.bookings().length).toBeGreaterThan(10);
    expect(shop.bookings().every((booking) => booking.customer.phone === '')).toBe(true);
  });

  it('แยกจากข้อมูลจริงของร้าน และแยกจากพื้นที่ทดลองของคนอื่น', async () => {
    const sandbox = openSandbox('tester');
    const realShop = openShop('customer');
    const otherSandbox = openShop('someone', { space: createSandboxSpace(), clock: simulatedClock });
    await Promise.all([sandbox, realShop, otherSandbox].map(untilReady));
    const busyBefore = otherSandbox.bookings().length;
    await sandbox.gateway.createBooking(bookingRequest({ date: TOMORROW, start: '15:00' }), CUSTOMER);
    expect(realShop.bookings()).toEqual([]);
    expect(otherSandbox.bookings()).toHaveLength(busyBefore);
  });

  it('ล้างข้อมูลแล้วได้ชุดใหม่ รายการที่จองไว้หายไป', async () => {
    const shop = openSandbox('tester');
    await untilReady(shop);
    const booking = await shop.gateway.createBooking(bookingRequest({ date: TOMORROW, start: '15:00' }), CUSTOMER);
    await shop.gateway.resetDemoData();
    expect(shop.gateway.getView()).toMatchObject({ loadState: 'ready', mine: [] });
    expect(shop.find(booking.id)).toBeUndefined();
  });

  it('ข้อมูลจริงของร้านล้างจากหน้าเว็บไม่ได้', async () => {
    const shop = openShop('customer');
    await untilReady(shop);
    await expect(shop.gateway.resetDemoData()).rejects.toMatchObject({ kind: 'not_allowed' });
  });

  it('จำลองลูกค้าอีกรายจองตัดหน้า: ฐานข้อมูลเป็นฝ่ายพบว่าห้องไม่ว่าง', async () => {
    const shop = openSandbox('tester');
    await untilReady(shop);
    shop.demoFlags.add('raceOnNextCreate');
    const request = bookingRequest({ date: TOMORROW, start: '15:00' });
    await expect(shop.gateway.createBooking(request, CUSTOMER)).rejects.toMatchObject({ kind: 'conflict' });
    expect(shop.gateway.getView().mine).toEqual([]);
    expect(shop.bookings().some((booking) => booking.date === TOMORROW && booking.startMinute === 15 * 60)).toBe(true);
  });

  it('จำลองคำขอล้มเหลว: แจ้งปัญหาการเชื่อมต่อ แล้วลองใหม่ได้', async () => {
    const shop = openSandbox('tester');
    await untilReady(shop);
    shop.demoFlags.add('failNextRequest');
    await shop.gateway.reload();
    expect(shop.gateway.getView().loadState).toBe('error');
    await shop.gateway.reload();
    expect(shop.gateway.getView().loadState).toBe('ready');
  });
});

describe('การเข้าสู่ระบบที่ฐานข้อมูลเป็นผู้ตรวจ', () => {
  it('รหัสผ่านผิดหรือไม่มีชื่อผู้ใช้นี้ เข้าไม่ได้', async () => {
    const shop = openSandbox('tester');
    await untilReady(shop);
    const [account, otherAccount] = demoStaffAccounts;
    for (const [username, password] of [
      [account.username, 'wrong-password'],
      [account.username, otherAccount.password],
      ['nobody', account.password],
    ]) {
      await expect(shop.staffAuth.signIn(username, password)).rejects.toMatchObject({ kind: 'unauthenticated' });
    }
    expect(shop.staffAuth.getSession()).toBeNull();
  });

  it('เข้าแล้วเห็นทุกรายการพร้อมข้อมูลลูกค้า ออกแล้วไม่เห็น', async () => {
    const shop = openSandbox('tester');
    await untilReady(shop);
    await shop.signIn('staff-morning');
    expect(shop.find('SB-D0A2')?.customer.phone).toBe('0800000102');

    shop.staffAuth.signOut();
    await untilReady(shop);
    expect(shop.find('SB-D0A2')).toBeUndefined();
    expect(shop.bookings().every((booking) => booking.customer.phone === '')).toBe(true);
  });

  it('สิทธิ์ถูกปิดที่ฐานข้อมูล: รายการถัดไปไม่ถูกบันทึก และกลับไปหน้าเข้าสู่ระบบพร้อมเหตุผล', async () => {
    const shop = openSandbox('tester');
    await untilReady(shop);
    await shop.signIn('staff-morning');
    await deleteDoc(doc(connectAsAdmin(), 'staffSessions', 'tester'));

    await expect(
      shop.gateway.applyAction('SB-D0A3', { type: 'confirm', depositReceived: true, note: '' }, 1, MORNING),
    ).rejects.toMatchObject({ kind: 'unauthenticated' });
    expect(shop.staffAuth.getSession()).toBeNull();
    expect(shop.staffAuth.getNotice()).not.toBe('');
  });
});

describe('งานของพนักงาน', () => {
  let shop: Shop;
  let customer: Shop;

  beforeEach(async () => {
    shop = openSandbox('front-desk');
    customer = openSandbox('customer');
    await Promise.all([untilReady(shop), untilReady(customer)]);
    await shop.signIn('staff-morning');
  });

  it('ยืนยันคำขอของลูกค้า แล้วลูกค้าเห็นสถานะใหม่เองโดยไม่ต้องโหลดหน้าใหม่', async () => {
    const booking = await customer.gateway.createBooking(bookingRequest({ date: TOMORROW, start: '15:00' }), CUSTOMER);
    await until(shop, () => shop.find(booking.id) !== undefined, 'พนักงานเห็นคำขอใหม่');
    await shop.gateway.applyAction(booking.id, { type: 'confirm', depositReceived: true, note: 'โอนแล้ว' }, 1, MORNING);
    await until(customer, () => customer.find(booking.id)?.status === 'confirmed', 'ลูกค้าเห็นว่ายืนยันแล้ว');
    expect(customer.find(booking.id)).toMatchObject({ depositReceived: true, revision: 2 });
  });

  it('เช็กอิน และบันทึกไม่มาตามนัดพร้อมปล่อยห้อง ช่วงที่ปล่อยจองใหม่ได้', async () => {
    await shop.gateway.applyAction('SB-D0C2', { type: 'check_in', note: '' }, revisionOf(shop, 'SB-D0C2'), MORNING);
    expect(shop.find('SB-D0C2')?.status).toBe('checked_in');

    await shop.gateway.applyAction(
      'SB-P1B1',
      { type: 'no_show', note: '', releaseRoom: true },
      revisionOf(shop, 'SB-P1B1'),
      MORNING,
    );
    expect(shop.find('SB-P1B1')).toMatchObject({ status: 'no_show', blocksAvailability: false });

    await shop.gateway.applyAction('SB-D0A3', { type: 'cancel', reason: 'ลูกค้าแจ้ง' }, revisionOf(shop, 'SB-D0A3'), MORNING);
    const walkIn = await shop.gateway.createBooking(
      bookingRequest({ date: TODAY, start: '17:30', durationMinutes: 120, channel: 'walk_in' }),
      MORNING,
      { confirmImmediately: true, depositReceived: true },
    );
    expect(walkIn).toMatchObject({ status: 'confirmed', depositReceived: true });
    expect(shop.find(walkIn.id)).toEqual(walkIn);
  });

  it('กันห้องไว้หลังไม่มาตามนัด แล้วลูกค้ามาถึง เช็กอินได้', async () => {
    await shop.gateway.applyAction('SB-D0A2', { type: 'no_show', note: '', releaseRoom: false }, revisionOf(shop, 'SB-D0A2'), MORNING);
    await shop.gateway.applyAction('SB-D0A2', { type: 'check_in', note: '' }, revisionOf(shop, 'SB-D0A2'), MORNING);
    expect(shop.find('SB-D0A2')).toMatchObject({ status: 'checked_in', blocksAvailability: true });
  });

  it('กันห้องไว้หลังไม่มาตามนัด แล้วปล่อยห้องทีหลัง', async () => {
    await shop.gateway.applyAction('SB-D0A2', { type: 'no_show', note: '', releaseRoom: false }, revisionOf(shop, 'SB-D0A2'), MORNING);
    await shop.gateway.applyAction('SB-D0A2', { type: 'release_room', note: '' }, revisionOf(shop, 'SB-D0A2'), MORNING);
    expect(shop.find('SB-D0A2')).toMatchObject({ status: 'no_show', blocksAvailability: false });
  });

  it('ส่งให้เจ้าของร้านตัดสินได้ แต่เจ้าของร้านเท่านั้นที่บันทึกผล', async () => {
    await shop.gateway.applyAction('SB-D1A1', { type: 'escalate', note: 'ขอส่วนลด' }, revisionOf(shop, 'SB-D1A1'), MORNING);
    await expect(
      shop.gateway.applyAction('SB-D1A1', { type: 'owner_decide', note: 'ได้' }, revisionOf(shop, 'SB-D1A1'), MORNING),
    ).rejects.toMatchObject({ kind: 'not_allowed' });

    const ownerShop = openSandbox('owner-phone');
    await untilReady(ownerShop);
    await ownerShop.signIn('owner-nan');
    await ownerShop.gateway.applyAction('SB-D1A1', { type: 'owner_decide', note: 'ลดได้' }, revisionOf(ownerShop, 'SB-D1A1'), OWNER);
    await until(shop, () => shop.find('SB-D1A1')?.needsOwnerDecision === false, 'พนักงานเห็นผลตัดสิน');
  });

  it('สองเครื่องแก้รายการเดียวกัน เครื่องที่ช้ากว่าได้รับแจ้งและเห็นฉบับล่าสุด', async () => {
    const second = openSandbox('back-office');
    await untilReady(second);
    await second.signIn('staff-afternoon');
    const revision = revisionOf(shop, 'SB-D0A3');
    await shop.gateway.applyAction('SB-D0A3', { type: 'confirm', depositReceived: false, note: '' }, revision, MORNING);

    await expect(
      second.gateway.applyAction('SB-D0A3', { type: 'cancel', reason: 'ซ้ำ' }, revision, {
        kind: 'staff',
        staffId: 'staff-afternoon',
      }),
    ).rejects.toMatchObject({ kind: 'stale' });
    expect(second.find('SB-D0A3')?.status).toBe('confirmed');
  });

  it('ลูกค้าค้นหาการจองที่พนักงานบันทึกให้ได้ และรายการตัวอย่างค้นหาได้', async () => {
    const booking = await shop.gateway.createBooking(
      bookingRequest({ date: TOMORROW, start: '15:00', phone: '0899999999', channel: 'line' }),
      MORNING,
    );
    expect((await customer.gateway.findByCodeAndPhone(booking.id, '0899999999'))?.channel).toBe('line');
    expect((await customer.gateway.findByCodeAndPhone('SB-D1B1', '0800000122'))?.id).toBe('SB-D1B1');
  });
});
