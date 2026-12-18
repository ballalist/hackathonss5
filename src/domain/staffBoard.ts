import type { Booking, IsoDate, MinuteOfDay, ShopDateTime } from './types';
import { type BusinessRules, isOpenAt } from './businessRules';
import { listBlockingBookings } from './availability';
import { getAttentionFlag, isHeldNoShow, isOpenBooking } from './bookingStatus';
import { formatTime, isBefore } from './time';

/** รายการจองของวันเดียว เรียงตามเวลาเริ่มแล้วตามห้อง */
export function listBookingsOn(date: IsoDate, bookings: Booking[]): Booking[] {
  return bookings
    .filter((booking) => booking.date === date)
    .sort((a, b) => a.startMinute - b.startMinute || a.roomId.localeCompare(b.roomId));
}

/** เหตุผลที่รายการต้องให้พนักงานจัดการ เรียงตามความเร่งด่วน */
export type QueueReason = 'overdue' | 'held_room' | 'owner_decision' | 'new_request';

export interface QueueEntry {
  booking: Booking;
  reason: QueueReason;
  message: string;
}

const QUEUE_PRIORITY: QueueReason[] = ['overdue', 'held_room', 'owner_decision', 'new_request'];

/**
 * คิวงานของพนักงานจากทุกวัน: รายการที่เลยเวลาแล้วสถานะยังค้าง, ห้องที่ยังกันไว้ให้ลูกค้าที่ไม่มาตามนัด,
 * เคสที่รอเจ้าของร้านตัดสิน, และคำขอใหม่
 * ใช้แทนการไล่อ่านสมุดจดตอนเปลี่ยนกะ (R04) กะถัดไปเห็นงานค้างทันที
 */
export function buildStaffQueue(bookings: Booking[], now: ShopDateTime, rules: BusinessRules): QueueEntry[] {
  const entries: QueueEntry[] = [];
  for (const booking of bookings) {
    const attention = getAttentionFlag(booking, now, rules);
    if (attention) {
      entries.push({ booking, reason: 'overdue', message: attention.message });
    } else if (isHeldNoShow(booking) && isBefore(now, booking.date, booking.endMinute)) {
      // ห้องยังถูกกันอยู่ทั้งที่ลูกค้าไม่มา: ต้องมีคนตัดสินใจเช็กอิน (ถ้ามาช้า) หรือปล่อยห้อง
      entries.push({
        booking,
        reason: 'held_room',
        message: `ไม่มาตามนัด ยังกันห้องไว้ถึง ${formatTime(booking.endMinute)} น.`,
      });
    } else if (isOpenBooking(booking) && booking.needsOwnerDecision) {
      entries.push({ booking, reason: 'owner_decision', message: 'รอเจ้าของร้านตัดสิน' });
    } else if (booking.status === 'pending') {
      entries.push({ booking, reason: 'new_request', message: 'คำขอใหม่ รอยืนยัน' });
    }
  }
  return entries.sort(
    (a, b) =>
      QUEUE_PRIORITY.indexOf(a.reason) - QUEUE_PRIORITY.indexOf(b.reason) ||
      a.booking.date.localeCompare(b.booking.date) ||
      a.booking.startMinute - b.booking.startMinute,
  );
}

export type RoomNow =
  | { state: 'closed' }
  /** nextStart = เวลาเริ่มของรายการถัดไปในวันนี้ หรือ null เมื่อว่างถึงปิดร้าน */
  | { state: 'free'; nextStart: MinuteOfDay | null }
  | { state: 'busy'; until: MinuteOfDay; booking: Booking };

/**
 * สถานะของห้องในนาทีนี้: ไม่ว่างถึงกี่โมง หรือว่างและรายการถัดไปเริ่มกี่โมง (R05)
 * ไม่บอกว่า "ว่างถึง" เวลาเริ่มของรายการถัดไป เพราะการจองใหม่ต้องจบก่อนนั้นตามเวลาเตรียมห้อง
 */
export function describeRoomNow(
  roomId: string,
  bookings: Booking[],
  now: ShopDateTime,
  rules: BusinessRules,
): RoomNow {
  if (!isOpenAt(now, rules)) return { state: 'closed' };

  const today = listBlockingBookings(roomId, now.date, bookings);
  const current = today.find((booking) => booking.startMinute <= now.minute && now.minute < booking.endMinute);
  if (current) return { state: 'busy', until: current.endMinute, booking: current };

  const next = today.find((booking) => booking.startMinute > now.minute);
  return { state: 'free', nextStart: next ? next.startMinute : null };
}
