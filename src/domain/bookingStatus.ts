import type { Actor, Booking, BookingEvent, BookingEventType, BookingStatus, ShopDateTime } from './types';
import type { BusinessRules } from './businessRules';
import { formatTime, fromShopDateTime, isBefore, toShopDateTime } from './time';

/** สถานะที่แสดงผล: เพิ่ม "ใช้ห้องเสร็จแล้ว" ซึ่งคำนวณจากเวลาหลังเช็กอิน */
export type DisplayStatus = BookingStatus | 'completed';

export const STATUS_LABELS: Record<DisplayStatus, string> = {
  pending: 'รอยืนยัน',
  confirmed: 'ยืนยันแล้ว',
  checked_in: 'เช็กอินแล้ว',
  completed: 'ใช้ห้องเสร็จแล้ว',
  cancelled: 'ยกเลิกแล้ว',
  no_show: 'ไม่มาตามนัด',
};

export function getDisplayStatus(booking: Booking, now: ShopDateTime): DisplayStatus {
  if (booking.status === 'checked_in' && !isBefore(now, booking.date, booking.endMinute)) {
    return 'completed';
  }
  return booking.status;
}

/** รายการที่ยังไม่จบ: ยังยืนยัน ยกเลิก หรือส่งให้เจ้าของร้านตัดสินได้ */
export function isOpenBooking(booking: Booking): boolean {
  return booking.status === 'pending' || booking.status === 'confirmed';
}

/**
 * บันทึกไม่มาตามนัดแล้วแต่ยังกันห้องไว้ (เผื่อลูกค้ามาช้า)
 * รายการแบบนี้ยังไม่จบ: ต้องเช็กอินเมื่อลูกค้ามาถึง หรือปล่อยห้อง อย่างใดอย่างหนึ่ง
 */
export function isHeldNoShow(booking: Booking): boolean {
  return booking.status === 'no_show' && booking.blocksAvailability;
}

export type StaffActionType = 'confirm' | 'check_in' | 'release_room' | 'no_show' | 'cancel';

/** ลำดับปุ่มการทำงานของพนักงาน เรียงตามขั้นของงาน ใช้เหมือนกันทุกที่ที่แสดงปุ่ม */
export const STAFF_ACTION_ORDER: readonly StaffActionType[] = [
  'confirm',
  'check_in',
  'release_room',
  'no_show',
  'cancel',
];

export const STAFF_ACTION_LABELS: Record<StaffActionType, string> = {
  confirm: 'ยืนยัน',
  check_in: 'เช็กอิน',
  release_room: 'ปล่อยห้อง',
  no_show: 'ไม่มาตามนัด',
  cancel: 'ยกเลิก',
};

export type BookingAction =
  | { type: 'confirm'; depositReceived: boolean; note: string }
  | { type: 'check_in'; note: string }
  | { type: 'cancel'; reason: string }
  | { type: 'no_show'; note: string; releaseRoom: boolean }
  | { type: 'release_room'; note: string }
  | { type: 'escalate'; note: string }
  | { type: 'owner_decide'; note: string };

export interface ActionAvailability {
  allowed: boolean;
  /** เหตุผลที่ยังทำไม่ได้ เป็นข้อความว่างเมื่อทำได้ */
  reason: string;
}

const ALLOWED: ActionAvailability = { allowed: true, reason: '' };

function denied(reason: string): ActionAvailability {
  return { allowed: false, reason };
}

/** พนักงานทำรายการนี้ได้หรือยัง พร้อมเหตุผลเมื่อยังทำไม่ได้ */
export function getStaffActionAvailability(
  booking: Booking,
  action: StaffActionType,
  now: ShopDateTime,
  rules: BusinessRules,
): ActionAvailability {
  switch (action) {
    case 'confirm':
      if (booking.status !== 'pending') return denied('ยืนยันได้เฉพาะคำขอที่รอยืนยัน');
      // เลยเวลาเริ่มแล้วยังยืนยันได้ (ลูกค้าอาจมาถึงร้านแล้ว) แต่เมื่อหมดช่วงเวลาจองแล้วไม่มีอะไรให้ยืนยัน
      return isBefore(now, booking.date, booking.endMinute)
        ? ALLOWED
        : denied('เลยเวลาจองแล้ว ยืนยันไม่ได้ ยกเลิกคำขอนี้แทน');

    case 'cancel':
      return isOpenBooking(booking) ? ALLOWED : denied('ยกเลิกได้เฉพาะรายการที่ยังไม่เช็กอิน');

    case 'check_in': {
      if (booking.status === 'no_show' && !booking.blocksAvailability) {
        return denied('ปล่อยห้องไปแล้ว ถ้าลูกค้ามาถึงให้บันทึกเป็นการจองใหม่');
      }
      // ลูกค้ามาช้าหลังถูกบันทึกไม่มาตามนัด: ยังเช็กอินได้ตราบที่ร้านยังกันห้องไว้
      if (booking.status !== 'confirmed' && !isHeldNoShow(booking)) {
        return denied('เช็กอินได้หลังยืนยันการจองแล้ว');
      }
      const opensAt = booking.startMinute - rules.checkInOpensMinutesBefore;
      if (isBefore(now, booking.date, opensAt)) {
        return denied(`เช็กอินได้ตั้งแต่ ${formatTime(opensAt)} ของวันที่จอง`);
      }
      if (!isBefore(now, booking.date, booking.endMinute)) {
        return denied('เลยเวลาจองแล้ว บันทึกไม่มาตามนัดหรือยกเลิกแทน');
      }
      return ALLOWED;
    }

    case 'release_room':
      if (!isHeldNoShow(booking)) return denied('ปล่อยห้องได้เฉพาะรายการไม่มาตามนัดที่ยังกันห้องไว้');
      return isBefore(now, booking.date, booking.endMinute)
        ? ALLOWED
        : denied('หมดช่วงเวลาจองแล้ว ไม่มีเวลาเหลือให้ปล่อย');

    case 'no_show': {
      if (booking.status !== 'confirmed') {
        return denied('บันทึกได้เฉพาะการจองที่ยืนยันแล้วและยังไม่เช็กอิน');
      }
      const allowedFrom = booking.startMinute + rules.noShowGraceMinutes;
      if (isBefore(now, booking.date, allowedFrom)) {
        return denied(
          `บันทึกได้หลัง ${formatTime(allowedFrom)} ของวันที่จอง (เลยเวลาเริ่ม ${rules.noShowGraceMinutes} นาที)`,
        );
      }
      return ALLOWED;
    }
  }
}

export function getCustomerCancelAvailability(booking: Booking, now: ShopDateTime): ActionAvailability {
  if (!isOpenBooking(booking)) {
    return denied('ยกเลิกได้เฉพาะการจองที่ยังไม่เช็กอิน');
  }
  if (!isBefore(now, booking.date, booking.startMinute)) {
    return denied('เลยเวลาเริ่มแล้ว ติดต่อร้านทาง LINE เพื่อยกเลิก');
  }
  return ALLOWED;
}

/** ยกเลิกตอนนี้แล้วได้มัดจำคืนหรือไม่ ตามจำนวนชั่วโมงก่อนเวลาเริ่ม */
export function isDepositRefundable(booking: Booking, nowMs: number, rules: BusinessRules): boolean {
  const startMs = fromShopDateTime({ date: booking.date, minute: booking.startMinute });
  return startMs - nowMs >= rules.freeCancelHours * 3_600_000;
}

export interface AttentionFlag {
  kind: 'request_past_start' | 'overdue_check_in';
  message: string;
}

/** รายการที่พนักงานควรจัดการก่อน เพราะเวลาเลยแล้วแต่สถานะยังค้าง */
export function getAttentionFlag(booking: Booking, now: ShopDateTime, rules: BusinessRules): AttentionFlag | null {
  if (booking.status === 'pending' && !isBefore(now, booking.date, booking.startMinute)) {
    return { kind: 'request_past_start', message: 'เลยเวลาเริ่มแล้ว ยังไม่ได้ยืนยันหรือปฏิเสธ' };
  }
  if (
    booking.status === 'confirmed' &&
    !isBefore(now, booking.date, booking.startMinute + rules.noShowGraceMinutes)
  ) {
    return { kind: 'overdue_check_in', message: 'เลยเวลาเริ่มแล้ว ยังไม่เช็กอิน' };
  }
  return null;
}

export function describeConfirmation(depositReceived: boolean, depositAmount: number, note: string): string {
  const deposit =
    depositAmount === 0 ? 'ยืนยันการจอง' : depositReceived ? 'ยืนยันการจอง รับมัดจำแล้ว' : 'ยืนยันการจอง ยังไม่ได้รับมัดจำ';
  return appendNote(deposit, note);
}

function appendNote(text: string, note: string): string {
  const trimmed = note.trim();
  return trimmed ? `${text} — ${trimmed}` : text;
}

/** ข้อผิดพลาดเมื่อพยายามเปลี่ยนสถานะที่กติกาไม่อนุญาต */
export class BookingRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BookingRuleError';
  }
}

function requireAllowed(availability: ActionAvailability): void {
  if (!availability.allowed) throw new BookingRuleError(availability.reason);
}

function requireText(value: string, message: string): string {
  const trimmed = value.trim();
  if (!trimmed) throw new BookingRuleError(message);
  return trimmed;
}

/**
 * ฉบับที่เก็บไว้มีการเปลี่ยนแปลงล่าสุดของฉบับที่ส่งไปแล้วหรือยัง
 * ประวัติของรายการเพิ่มได้อย่างเดียว เหตุการณ์ที่บันทึกแล้วจึงยังอยู่แม้มีคนแก้รายการต่อหลังจากนั้น
 */
export function includesLatestChange(stored: Booking, sent: Booking): boolean {
  const change = sent.history.at(-1);
  return (
    change !== undefined &&
    stored.id === sent.id &&
    stored.history.some((event) => event.type === change.type && event.at === change.at)
  );
}

/**
 * คืนรายการจองฉบับใหม่หลังทำ action (ไม่แก้ของเดิม)
 * เพิ่ม revision และบันทึกผู้ทำกับเวลาไว้ในประวัติทุกครั้ง
 */
export function applyBookingAction(
  booking: Booking,
  action: BookingAction,
  actor: Actor,
  nowMs: number,
  rules: BusinessRules,
): Booking {
  const now = toShopDateTime(nowMs);
  const next = (patch: Partial<Booking>, type: BookingEventType, detail: string): Booking => {
    const event: BookingEvent = { at: nowMs, actor, type, detail };
    return {
      ...booking,
      ...patch,
      revision: booking.revision + 1,
      updatedAt: nowMs,
      history: [...booking.history, event],
    };
  };

  switch (action.type) {
    case 'confirm':
      requireAllowed(getStaffActionAvailability(booking, 'confirm', now, rules));
      return next(
        { status: 'confirmed', depositReceived: action.depositReceived },
        'confirmed',
        describeConfirmation(action.depositReceived, booking.depositAmount, action.note),
      );

    case 'check_in': {
      requireAllowed(getStaffActionAvailability(booking, 'check_in', now, rules));
      const detail = booking.status === 'no_show' ? 'ลูกค้ามาถึงหลังบันทึกไม่มาตามนัด เช็กอินแล้ว' : 'ลูกค้าเช็กอิน';
      return next({ status: 'checked_in' }, 'checked_in', appendNote(detail, action.note));
    }

    case 'cancel': {
      if (actor.kind === 'customer') {
        requireAllowed(getCustomerCancelAvailability(booking, now));
        return next(
          { status: 'cancelled', blocksAvailability: false },
          'cancelled',
          appendNote('ลูกค้ายกเลิกเอง', action.reason),
        );
      }
      requireAllowed(getStaffActionAvailability(booking, 'cancel', now, rules));
      const reason = requireText(action.reason, 'ระบุเหตุผลที่ยกเลิก');
      return next({ status: 'cancelled', blocksAvailability: false }, 'cancelled', `ยกเลิกโดยร้าน — ${reason}`);
    }

    case 'no_show':
      requireAllowed(getStaffActionAvailability(booking, 'no_show', now, rules));
      return next(
        { status: 'no_show', blocksAvailability: !action.releaseRoom },
        'no_show',
        appendNote(
          action.releaseRoom ? 'บันทึกไม่มาตามนัด และปล่อยห้อง' : 'บันทึกไม่มาตามนัด ยังกันห้องไว้',
          action.note,
        ),
      );

    case 'release_room':
      requireAllowed(getStaffActionAvailability(booking, 'release_room', now, rules));
      return next({ blocksAvailability: false }, 'room_released', appendNote('ปล่อยห้องให้จองได้', action.note));

    case 'escalate': {
      if (!isOpenBooking(booking)) {
        throw new BookingRuleError('ส่งให้เจ้าของร้านตัดสินได้เฉพาะรายการที่รอยืนยันหรือยืนยันแล้ว');
      }
      if (booking.needsOwnerDecision) throw new BookingRuleError('รายการนี้รอเจ้าของร้านตัดสินอยู่แล้ว');
      const note = requireText(action.note, 'ระบุเรื่องที่ต้องการให้เจ้าของร้านตัดสิน');
      return next({ needsOwnerDecision: true }, 'escalated', `ส่งให้เจ้าของร้านตัดสิน — ${note}`);
    }

    case 'owner_decide': {
      if (!booking.needsOwnerDecision) throw new BookingRuleError('รายการนี้ไม่ได้รอเจ้าของร้านตัดสิน');
      const note = requireText(action.note, 'ระบุผลการตัดสิน');
      return next({ needsOwnerDecision: false }, 'owner_decided', `เจ้าของร้านตัดสินแล้ว — ${note}`);
    }
  }
}
