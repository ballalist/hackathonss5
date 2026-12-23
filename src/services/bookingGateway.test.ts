import { describe, expect, it, vi } from 'vitest';
import { rooms } from '../data/rooms';
import { staffMembers } from '../data/staff';
import { businessRules as rules } from '../domain/businessRules';
import type { BookingRequestInput } from '../domain/bookingValidation';
import type { Actor } from '../domain/types';
import { atMs, makeBooking, minutes } from '../testing/fixtures';
import type { DemoFlag } from './apiError';
import { BookingApi } from './bookingApi';
import { type BookingGateway, DeferredBookingGateway, LocalBookingGateway } from './bookingGateway';
import { BOOKINGS_STORAGE_KEY, BookingRepository } from './bookingRepository';
import { MemoryStorage } from './storage';

const customer: Actor = { kind: 'customer' };

function request(overrides: Partial<BookingRequestInput> = {}): BookingRequestInput {
  return {
    roomId: 'shift',
    selection: { date: '2026-12-19', startMinute: minutes('13:00'), durationMinutes: 120 },
    attendeeCount: 4,
    customer: { name: 'คุณกานต์', phone: '0812345678', lineName: '' },
    note: '',
    channel: 'web',
    ...overrides,
  };
}

/** สองแท็บของเบราว์เซอร์เดียวกัน: ที่เก็บเดียวกัน แต่คนละหน้า */
function setupTabs() {
  const storage = new MemoryStorage();
  const flags = new Set<DemoFlag>();
  const openTab = () => {
    const storageListeners: ((event: { key: string | null }) => void)[] = [];
    const api = new BookingApi({
      repository: new BookingRepository(storage, () => [makeBooking({ id: 'SB-SEED' })]),
      rooms,
      staff: staffMembers,
      rules,
      clock: () => atMs('2026-12-18', '10:00'),
      signedInStaffId: () => null,
      latencyMs: 0,
      demo: { consume: (flag) => flags.delete(flag) },
    });
    const gateway = new LocalBookingGateway(api, {
      addEventListener: (_type, listener) => storageListeners.push(listener),
    });
    const hearStorageEvent = (key: string | null) => storageListeners.forEach((listener) => listener({ key }));
    return { gateway, hearStorageEvent };
  };
  return { openTab, flags };
}

const idsOf = (gateway: BookingGateway) => gateway.getView().bookings.map((booking) => booking.id);

describe('LocalBookingGateway', () => {
  it('เริ่มที่กำลังโหลด แล้วได้รายการที่เก็บในเบราว์เซอร์ โดยไม่รู้ว่ารายการไหนเป็นของใคร', async () => {
    const { gateway } = setupTabs().openTab();
    expect(gateway.getView()).toMatchObject({ loadState: 'loading', bookings: [] });
    await gateway.reload();
    expect(gateway.getView()).toMatchObject({ loadState: 'ready', loadError: '', mine: null });
    expect(idsOf(gateway)).toEqual(['SB-SEED']);
  });

  it('จองสำเร็จแล้วหน้าจอเห็นรายการใหม่ทันที', async () => {
    const { gateway } = setupTabs().openTab();
    await gateway.reload();
    const booking = await gateway.createBooking(request(), customer);
    expect(idsOf(gateway)).toContain(booking.id);
  });

  it('จองไม่สำเร็จเพราะมีคนจองตัดหน้า: หน้าจอเห็นรายการที่ทำให้ห้องไม่ว่าง', async () => {
    const { openTab, flags } = setupTabs();
    const { gateway } = openTab();
    await gateway.reload();
    flags.add('raceOnNextCreate');
    await expect(gateway.createBooking(request(), customer)).rejects.toMatchObject({ kind: 'conflict' });
    expect(gateway.getView().bookings).toHaveLength(2);
  });

  it('รับรายการที่แท็บอื่นบันทึก และไม่สนใจการเปลี่ยนแปลงของข้อมูลอื่นในที่เก็บเดียวกัน', async () => {
    const { openTab } = setupTabs();
    const first = openTab();
    const second = openTab();
    await Promise.all([first.gateway.reload(), second.gateway.reload()]);
    const booking = await second.gateway.createBooking(request(), customer);

    first.hearStorageEvent('something-else');
    expect(idsOf(first.gateway)).not.toContain(booking.id);
    first.hearStorageEvent(BOOKINGS_STORAGE_KEY);
    expect(idsOf(first.gateway)).toContain(booking.id);
  });

  it('โหลดไม่สำเร็จแล้วลองใหม่ได้', async () => {
    const { openTab, flags } = setupTabs();
    const { gateway } = openTab();
    flags.add('failNextRequest');
    await gateway.reload();
    expect(gateway.getView().loadState).toBe('error');
    expect(gateway.getView().loadError).not.toBe('');
    await gateway.reload();
    expect(gateway.getView()).toMatchObject({ loadState: 'ready', loadError: '' });
  });
});

describe('DeferredBookingGateway', () => {
  it('คำขอที่เข้ามาก่อนรู้แหล่งข้อมูลรอไว้ แล้วทำต่อเมื่อพร้อม', async () => {
    const deferred = new DeferredBookingGateway();
    const listener = vi.fn();
    deferred.subscribe(listener);
    expect(deferred.getView().loadState).toBe('loading');
    const early = deferred.createBooking(request(), customer);

    const { gateway } = setupTabs().openTab();
    await gateway.reload();
    deferred.resolve(gateway);

    const booking = await early;
    expect(deferred.getView()).toBe(gateway.getView());
    expect(idsOf(deferred)).toContain(booking.id);
    expect(listener).toHaveBeenCalled();
    expect(() => deferred.resolve(gateway)).toThrow();
  });

  it('เตรียมแหล่งข้อมูลไม่สำเร็จ: แสดงข้อความ และกดลองใหม่แล้วเริ่มเตรียมใหม่หนึ่งครั้ง', async () => {
    const deferred = new DeferredBookingGateway();
    const retry = vi.fn();
    deferred.fail('เชื่อมต่อไม่ได้', retry);
    expect(deferred.getView()).toMatchObject({ loadState: 'error', loadError: 'เชื่อมต่อไม่ได้' });

    await deferred.reload();
    await deferred.reload();
    expect(retry).toHaveBeenCalledTimes(1);
    expect(deferred.getView().loadState).toBe('loading');
  });

  it('คืน view เดิมจนกว่าข้อมูลจะเปลี่ยน เพื่อให้หน้าจอไม่วาดซ้ำโดยไม่จำเป็น', () => {
    const deferred = new DeferredBookingGateway();
    expect(deferred.getView()).toBe(deferred.getView());
    deferred.fail('เชื่อมต่อไม่ได้', () => undefined);
    expect(deferred.getView()).toBe(deferred.getView());
  });
});
