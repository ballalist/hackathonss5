import type { Booking, IsoDate, MinuteOfDay, ShopDateTime } from './types';
import { type BusinessRules, listStartMinutes } from './businessRules';

export interface BookingConflict {
  /** overlap = เวลาทับกันจริง, buffer = ไม่ทับแต่เว้นเวลาเตรียมห้องไม่พอ */
  kind: 'overlap' | 'buffer';
  booking: Booking;
}

export interface SlotQuery {
  roomId: string;
  date: IsoDate;
  startMinute: MinuteOfDay;
  endMinute: MinuteOfDay;
  bookings: Booking[];
  bufferMinutes: number;
  /** ข้ามรายการนี้เมื่อกำลังตรวจรายการเดิมของตัวเอง */
  ignoreBookingId?: string;
}

/**
 * หาการจองที่ขัดกับช่วงเวลา [start, end) ในห้องเดียวกัน
 * นับเฉพาะรายการที่ยังกันห้องอยู่ (blocksAvailability) และคืนการทับกันจริงก่อน buffer
 */
export function findConflict(query: SlotQuery): BookingConflict | null {
  const { roomId, date, startMinute, endMinute, bookings, bufferMinutes, ignoreBookingId } = query;
  let bufferConflict: BookingConflict | null = null;

  for (const booking of bookings) {
    if (!booking.blocksAvailability) continue;
    if (booking.roomId !== roomId || booking.date !== date || booking.id === ignoreBookingId) continue;

    if (startMinute < booking.endMinute && endMinute > booking.startMinute) {
      return { kind: 'overlap', booking };
    }
    const tooClose =
      startMinute < booking.endMinute + bufferMinutes && endMinute + bufferMinutes > booking.startMinute;
    if (tooClose && !bufferConflict) {
      bufferConflict = { kind: 'buffer', booking };
    }
  }
  return bufferConflict;
}

/** รายการที่กันห้องอยู่ของห้องและวันนั้น เรียงตามเวลาเริ่ม */
export function listBlockingBookings(roomId: string, date: IsoDate, bookings: Booking[]): Booking[] {
  return bookings
    .filter((booking) => booking.blocksAvailability && booking.roomId === roomId && booking.date === date)
    .sort((a, b) => a.startMinute - b.startMinute);
}

/** เลือกเวลาเริ่มที่ใกล้เวลาที่ผู้ใช้ขอมากที่สุดไม่เกิน limit ค่า แล้วเรียงตามเวลาเพื่อให้อ่านง่าย */
export function pickNearestStarts(starts: MinuteOfDay[], requestedStart: MinuteOfDay, limit: number): MinuteOfDay[] {
  return [...starts]
    .sort((a, b) => Math.abs(a - requestedStart) - Math.abs(b - requestedStart) || a - b)
    .slice(0, limit)
    .sort((a, b) => a - b);
}

/** เวลาเริ่มอื่นในวันเดียวกันที่ห้องนี้ว่างพอสำหรับระยะเวลาที่ต้องการ */
export function findFreeStartMinutes(params: {
  roomId: string;
  date: IsoDate;
  durationMinutes: number;
  bookings: Booking[];
  rules: BusinessRules;
  now: ShopDateTime;
}): MinuteOfDay[] {
  const { roomId, date, durationMinutes, bookings, rules, now } = params;
  return listStartMinutes(rules).filter((startMinute) => {
    const endMinute = startMinute + durationMinutes;
    if (endMinute > rules.closeMinute) return false;
    if (date === now.date && startMinute <= now.minute) return false;
    return (
      findConflict({ roomId, date, startMinute, endMinute, bookings, bufferMinutes: rules.bufferMinutes }) === null
    );
  });
}
