import { describe, expect, it } from 'vitest';
import { findConflict } from '../domain/availability';
import { getStaffActionAvailability } from '../domain/bookingStatus';
import { businessRules, isOpenAt } from '../domain/businessRules';
import { fromShopDateTime } from '../domain/time';
import type { Booking, ShopDateTime } from '../domain/types';
import { at } from '../testing/fixtures';
import { rooms } from './rooms';
import { createSeedBookings, suggestDemoMoment } from './seedBookings';

/** ช่วงเวลาที่ผู้ทดสอบอาจเปิดต้นแบบ: ก่อนเปิดร้าน ระหว่างวัน หลังปิดร้าน และวันหยุด */
const OPENING_MOMENTS: ShopDateTime[] = [
  at('2026-12-18', '07:30'),
  at('2026-12-18', '09:40'),
  at('2026-12-18', '13:10'),
  at('2026-12-18', '16:20'),
  at('2026-12-18', '23:05'),
  at('2026-12-21', '11:00'),
  at('2026-12-31', '10:00'),
];

function seedAt(now: ShopDateTime): Booking[] {
  return createSeedBookings(fromShopDateTime(now), businessRules, rooms);
}

function label(now: ShopDateTime): string {
  return `${now.date} นาทีที่ ${now.minute}`;
}

describe('ข้อมูลตัวอย่าง', () => {
  it.each(OPENING_MOMENTS.map((now) => [label(now), now] as const))(
    'ไม่มีรายการที่ผิดกติกาของระบบเอง เมื่อสร้างตอน %s',
    (_label, now) => {
      const bookings = seedAt(now);
      const nowMs = fromShopDateTime(now);
      expect(new Set(bookings.map((booking) => booking.id)).size).toBe(bookings.length);

      for (const booking of bookings) {
        expect(isOpenAt({ date: booking.date, minute: booking.startMinute }, businessRules)).toBe(true);
        expect(booking.endMinute).toBeLessThanOrEqual(businessRules.closeMinute);
        expect(booking.startMinute % businessRules.slotMinutes).toBe(0);

        const room = rooms.find((candidate) => candidate.id === booking.roomId);
        expect(booking.attendeeCount).toBeLessThanOrEqual(room?.capacity ?? 0);

        // ไม่มีเหตุการณ์ในประวัติที่เกิดหลังเวลาปัจจุบัน
        expect(Math.max(...booking.history.map((event) => event.at))).toBeLessThanOrEqual(nowMs);

        if (!booking.blocksAvailability) continue;
        const conflict = findConflict({
          roomId: booking.roomId,
          date: booking.date,
          startMinute: booking.startMinute,
          endMinute: booking.endMinute,
          bookings,
          bufferMinutes: businessRules.bufferMinutes,
          ignoreBookingId: booking.id,
        });
        expect(conflict, `${booking.id} ชนกับ ${conflict?.booking.id}`).toBeNull();
      }
    },
  );

  it('เปิดระหว่างวัน: มีรายการที่เช็กอินได้ทันทีหนึ่งรายการ และรายการอื่นที่เริ่มแล้วเช็กอินไปแล้ว', () => {
    const now = at('2026-12-18', '13:10');
    const bookings = seedAt(now);

    // 13:10 มีสองรายการที่เริ่ม 13:00 (ห้อง Tab และ Ctrl) รายการแรกในชุดข้อมูลถูกปล่อยไว้ยังไม่เช็กอิน
    const canCheckIn = bookings.filter(
      (booking) => getStaffActionAvailability(booking, 'check_in', now, businessRules).allowed,
    );
    expect(canCheckIn.map((booking) => booking.id)).toEqual(['SB-D0A2']);

    const startedToday = bookings.filter(
      (booking) => booking.date === now.date && booking.startMinute <= now.minute && booking.id !== 'SB-D0A2',
    );
    expect(startedToday.every((booking) => booking.status === 'checked_in' || !booking.blocksAvailability)).toBe(
      true,
    );
  });

  it('มีรายการค้างจากวันก่อนและคำขอใหม่ไว้ให้ทดสอบคิวของพนักงาน', () => {
    const byId = new Map(seedAt(at('2026-12-18', '13:40')).map((booking) => [booking.id, booking]));
    expect(byId.get('SB-D0A1')?.status).toBe('checked_in');
    expect(byId.get('SB-D0A3')?.status).toBe('pending');
    expect(byId.get('SB-P1B1')).toMatchObject({ status: 'confirmed', date: '2026-12-17' });
  });

  it('วันหยุดร้าน: ย้ายรายการของ "วันนี้" ไปวันเปิดร้านถัดไป', () => {
    const bookings = seedAt(at('2026-12-21', '11:00'));
    expect(bookings.some((booking) => booking.date === '2026-12-21')).toBe(false);
    expect(bookings.filter((booking) => booking.date === '2026-12-22').length).toBeGreaterThan(0);
  });
});

describe('เวลาจำลองที่แนะนำ', () => {
  it('ก่อน 12:50 ของวันเปิดร้านใช้วันเดียวกัน หลังจากนั้นใช้วันเปิดร้านถัดไป', () => {
    expect(suggestDemoMoment(at('2026-12-18', '07:30'), businessRules)).toEqual(at('2026-12-18', '12:50'));
    expect(suggestDemoMoment(at('2026-12-18', '23:05'), businessRules)).toEqual(at('2026-12-19', '12:50'));
  });

  it('ข้ามวันหยุดประจำสัปดาห์และวันหยุดพิเศษ', () => {
    expect(suggestDemoMoment(at('2026-12-20', '21:00'), businessRules)).toEqual(at('2026-12-22', '12:50'));
    expect(suggestDemoMoment(at('2026-12-30', '21:00'), businessRules)).toEqual(at('2027-01-02', '12:50'));
  });

  it.each(OPENING_MOMENTS.filter((now) => !isOpenAt(now, businessRules)).map((now) => [label(now), now] as const))(
    'เปิดนอกเวลาร้านตอน %s แล้วจำลองเวลา: มีทั้งรายการที่เช็กอินได้และบันทึกไม่มาตามนัดได้',
    (_label, now) => {
      const bookings = seedAt(now);
      const demoNow = suggestDemoMoment(now, businessRules);

      expect(isOpenAt(demoNow, businessRules)).toBe(true);
      const allows = (action: 'check_in' | 'no_show') =>
        bookings.some((booking) => getStaffActionAvailability(booking, action, demoNow, businessRules).allowed);
      expect(allows('check_in')).toBe(true);
      expect(allows('no_show')).toBe(true);
    },
  );
});
