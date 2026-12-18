import type {
  Booking,
  BookingChannel,
  ConfirmedTimeSelection,
  CustomerContact,
  MinuteOfDay,
  Room,
  ShopDateTime,
  TimeSelection,
} from './types';
import { type BusinessRules, getClosure, lastOpenBookableDate } from './businessRules';
import { findConflict, findFreeStartMinutes, pickNearestStarts } from './availability';
import {
  WEEKDAY_NAMES,
  diffInDays,
  formatDateLong,
  formatDuration,
  formatTime,
  formatTimeRange,
  isValidIsoDate,
} from './time';

export type FieldKey =
  | 'date'
  | 'startTime'
  | 'duration'
  | 'attendeeCount'
  | 'room'
  | 'customerName'
  | 'customerPhone'
  | 'acceptTerms';

export type RuleCode =
  | 'date_required'
  | 'date_invalid'
  | 'date_in_past'
  | 'date_beyond_horizon'
  | 'date_closed'
  | 'start_required'
  | 'start_outside_hours'
  | 'start_off_slot'
  | 'start_in_past'
  | 'duration_required'
  | 'duration_too_short'
  | 'duration_too_long'
  | 'duration_off_step'
  | 'end_after_close'
  | 'attendees_invalid'
  | 'attendees_over_capacity'
  | 'room_required'
  | 'room_conflict'
  | 'room_buffer'
  | 'name_required'
  | 'phone_required'
  | 'phone_invalid'
  | 'terms_required';

/** ผลตรวจหนึ่งข้อ: บอกช่องที่ผิดและข้อความที่อธิบายวิธีแก้ */
export interface RuleIssue {
  code: RuleCode;
  field: FieldKey;
  message: string;
}

function issue(code: RuleCode, field: FieldKey, message: string): RuleIssue {
  return { code, field, message };
}

export function issuesForField(issues: RuleIssue[], field: FieldKey): RuleIssue[] {
  return issues.filter((item) => item.field === field);
}

/** ตรวจวัน เวลาเริ่ม และระยะเวลา ตามกติกาเวลาเปิดร้าน วันปิด รอบเวลา และระยะจองล่วงหน้า */
export function validateTimeSelection(
  selection: TimeSelection,
  rules: BusinessRules,
  now: ShopDateTime,
): RuleIssue[] {
  const issues: RuleIssue[] = [];
  const { date, startMinute, durationMinutes } = selection;

  let dateIsUsable = false;
  if (!date) {
    issues.push(issue('date_required', 'date', 'เลือกวันที่ต้องการใช้ห้อง'));
  } else if (!isValidIsoDate(date)) {
    issues.push(issue('date_invalid', 'date', 'วันที่ไม่ถูกต้อง เลือกวันที่อีกครั้ง'));
  } else if (date < now.date) {
    issues.push(issue('date_in_past', 'date', 'วันที่นี้ผ่านมาแล้ว เลือกวันนี้หรือวันถัดไป'));
  } else if (diffInDays(now.date, date) > rules.maxAdvanceDays) {
    const lastDate = formatDateLong(lastOpenBookableDate(now.date, rules));
    issues.push(
      issue(
        'date_beyond_horizon',
        'date',
        `จองล่วงหน้าได้ไม่เกิน ${rules.maxAdvanceDays} วัน เลือกได้ถึง${lastDate}`,
      ),
    );
  } else {
    const closure = getClosure(date, rules);
    if (closure?.kind === 'weekly') {
      issues.push(issue('date_closed', 'date', `ร้านปิดทุกวัน${WEEKDAY_NAMES[closure.weekday]} เลือกวันอื่น`));
    } else if (closure?.kind === 'special') {
      issues.push(issue('date_closed', 'date', `ร้านปิด${formatDateLong(date)} (${closure.label}) เลือกวันอื่น`));
    } else {
      dateIsUsable = true;
    }
  }

  let usableStart: MinuteOfDay | null = null;
  if (startMinute === null) {
    issues.push(issue('start_required', 'startTime', 'เลือกเวลาเริ่ม'));
  } else if (startMinute < rules.openMinute || startMinute >= rules.closeMinute) {
    issues.push(
      issue(
        'start_outside_hours',
        'startTime',
        `ร้านเปิด ${formatTimeRange(rules.openMinute, rules.closeMinute)} น. เลือกเวลาเริ่มในช่วงนี้`,
      ),
    );
  } else if ((startMinute - rules.openMinute) % rules.slotMinutes !== 0) {
    const previous = startMinute - ((startMinute - rules.openMinute) % rules.slotMinutes);
    const next = previous + rules.slotMinutes;
    const examples =
      next < rules.closeMinute ? `${formatTime(previous)} หรือ ${formatTime(next)}` : formatTime(previous);
    issues.push(
      issue('start_off_slot', 'startTime', `เวลาเริ่มต้องลงรอบทุก ${rules.slotMinutes} นาที เช่น ${examples}`),
    );
  } else {
    usableStart = startMinute;
  }

  let usableDuration: number | null = null;
  if (durationMinutes === null) {
    issues.push(issue('duration_required', 'duration', 'เลือกระยะเวลาที่ต้องการใช้ห้อง'));
  } else if (durationMinutes < rules.minDurationMinutes) {
    issues.push(
      issue('duration_too_short', 'duration', `จองขั้นต่ำ ${formatDuration(rules.minDurationMinutes)} ต่อครั้ง`),
    );
  } else if (durationMinutes > rules.maxDurationMinutes) {
    issues.push(
      issue('duration_too_long', 'duration', `จองได้สูงสุด ${formatDuration(rules.maxDurationMinutes)} ต่อครั้ง`),
    );
  } else if ((durationMinutes - rules.minDurationMinutes) % rules.durationStepMinutes !== 0) {
    issues.push(
      issue('duration_off_step', 'duration', `ระยะเวลาต้องเพิ่มทีละ ${rules.durationStepMinutes} นาที`),
    );
  } else {
    usableDuration = durationMinutes;
  }

  if (usableStart !== null && usableDuration !== null) {
    const endMinute = usableStart + usableDuration;
    if (endMinute > rules.closeMinute) {
      issues.push(
        issue(
          'end_after_close',
          'duration',
          `เวลาสิ้นสุด ${formatTime(endMinute)} เกินเวลาปิดร้าน ${formatTime(rules.closeMinute)} ลดระยะเวลาหรือเริ่มให้เร็วขึ้น`,
        ),
      );
    }
  }

  if (dateIsUsable && usableStart !== null && date === now.date && usableStart <= now.minute) {
    issues.push(
      issue(
        'start_in_past',
        'startTime',
        `เวลา ${formatTime(usableStart)} ของวันนี้ผ่านไปแล้ว เลือกเวลาหลัง ${formatTime(now.minute)}`,
      ),
    );
  }

  return issues;
}

export function toConfirmedSelection(selection: TimeSelection): ConfirmedTimeSelection | null {
  if (selection.startMinute === null || selection.durationMinutes === null) return null;
  return {
    date: selection.date,
    startMinute: selection.startMinute,
    durationMinutes: selection.durationMinutes,
  };
}

export function validateAttendeeCount(attendeeCount: number, rooms: Room[]): RuleIssue[] {
  if (!Number.isInteger(attendeeCount) || attendeeCount < 1) {
    return [issue('attendees_invalid', 'attendeeCount', 'ระบุจำนวนคนเป็นจำนวนเต็มตั้งแต่ 1 คนขึ้นไป')];
  }
  const largestCapacity = Math.max(...rooms.map((room) => room.capacity));
  if (attendeeCount > largestCapacity) {
    return [
      issue(
        'attendees_over_capacity',
        'attendeeCount',
        `ห้องที่ใหญ่ที่สุดรองรับ ${largestCapacity} คน ลดจำนวนคนหรือติดต่อร้านทาง LINE`,
      ),
    ];
  }
  return [];
}

/** ตรวจว่าห้องนี้รับการจองช่วงเวลานี้ได้หรือไม่: ความจุ เวลาชน และเวลาเตรียมห้อง */
export function validateRoomChoice(params: {
  room: Room;
  selection: ConfirmedTimeSelection;
  attendeeCount: number;
  bookings: Booking[];
  rules: BusinessRules;
  ignoreBookingId?: string;
}): RuleIssue[] {
  const { room, selection, attendeeCount, bookings, rules, ignoreBookingId } = params;

  if (attendeeCount > room.capacity) {
    return [
      issue(
        'attendees_over_capacity',
        'room',
        `ห้อง ${room.name} รองรับ ${room.capacity} คน เลือกห้องที่ใหญ่ขึ้นหรือลดจำนวนคน`,
      ),
    ];
  }

  const conflict = findConflict({
    roomId: room.id,
    date: selection.date,
    startMinute: selection.startMinute,
    endMinute: selection.startMinute + selection.durationMinutes,
    bookings,
    bufferMinutes: rules.bufferMinutes,
    ignoreBookingId,
  });
  if (!conflict) return [];

  const takenRange = formatTimeRange(conflict.booking.startMinute, conflict.booking.endMinute);
  if (conflict.kind === 'overlap') {
    return [
      issue('room_conflict', 'room', `ห้อง ${room.name} มีการจองช่วง ${takenRange} แล้ว เลือกเวลาอื่นหรือห้องอื่น`),
    ];
  }
  return [
    issue(
      'room_buffer',
      'room',
      `ต้องเว้น ${rules.bufferMinutes} นาทีเพื่อเตรียมห้อง ก่อนและหลังการจองช่วง ${takenRange}`,
    ),
  ];
}

export type RoomAvailability =
  | { status: 'available' }
  | { status: 'unavailable'; reason: RuleIssue; alternativeStarts: MinuteOfDay[] };

/** จำนวนเวลาเริ่มอื่นที่เสนอให้ลูกค้าเมื่อห้องไม่ว่าง */
const MAX_ALTERNATIVE_STARTS = 6;

/** สรุปสถานะห้องสำหรับผลค้นหา พร้อมเวลาอื่นที่ว่างในวันเดียวกันซึ่งใกล้เวลาที่ขอที่สุดเมื่อห้องไม่ว่าง */
export function evaluateRoom(params: {
  room: Room;
  selection: ConfirmedTimeSelection;
  attendeeCount: number;
  bookings: Booking[];
  rules: BusinessRules;
  now: ShopDateTime;
}): RoomAvailability {
  const { room, selection, bookings, rules, now } = params;
  const issues = validateRoomChoice(params);
  if (issues.length === 0) return { status: 'available' };

  const reason = issues[0];
  const alternativeStarts =
    reason.code === 'attendees_over_capacity'
      ? []
      : pickNearestStarts(
          findFreeStartMinutes({
            roomId: room.id,
            date: selection.date,
            durationMinutes: selection.durationMinutes,
            bookings,
            rules,
            now,
          }),
          selection.startMinute,
          MAX_ALTERNATIVE_STARTS,
        );
  return { status: 'unavailable', reason, alternativeStarts };
}

export function normalizePhone(value: string): string {
  return value.replace(/[\s-]/g, '');
}

/** จัดกลุ่มตัวเลขให้อ่านง่าย เช่น 0812345678 = "081 234 5678" */
export function formatPhone(phone: string): string {
  if (/^\d{10}$/.test(phone)) return `${phone.slice(0, 3)} ${phone.slice(3, 6)} ${phone.slice(6)}`;
  if (/^\d{9}$/.test(phone)) return `${phone.slice(0, 2)} ${phone.slice(2, 5)} ${phone.slice(5)}`;
  return phone;
}

export function validateTermsAccepted(accepted: boolean): RuleIssue[] {
  return accepted ? [] : [issue('terms_required', 'acceptTerms', 'ติ๊กยอมรับเงื่อนไขการจองก่อนส่งคำขอ')];
}

function isBlank(value: string): boolean {
  return !/\S/.test(value);
}

export function validateCustomerContact(customer: CustomerContact): RuleIssue[] {
  const issues: RuleIssue[] = [];
  if (isBlank(customer.name)) {
    issues.push(issue('name_required', 'customerName', 'กรอกชื่อผู้จอง'));
  }
  const phone = normalizePhone(customer.phone);
  if (phone === '') {
    issues.push(issue('phone_required', 'customerPhone', 'กรอกเบอร์โทรสำหรับติดต่อกลับ'));
  } else if (!/^0\d{8,9}$/.test(phone)) {
    issues.push(
      issue('phone_invalid', 'customerPhone', 'เบอร์โทรต้องขึ้นต้นด้วย 0 และมี 9–10 หลัก เช่น 081 234 5678'),
    );
  }
  return issues;
}

export interface BookingRequestInput {
  roomId: string;
  selection: TimeSelection;
  attendeeCount: number;
  customer: CustomerContact;
  note: string;
  channel: BookingChannel;
}

export interface ValidationContext {
  rooms: Room[];
  bookings: Booking[];
  rules: BusinessRules;
  now: ShopDateTime;
}

/** ตรวจคำขอจองทั้งรายการ ใช้ทั้งก่อนส่งในฟอร์มและตอนบันทึกจริงในชั้นข้อมูล */
export function validateBookingRequest(input: BookingRequestInput, context: ValidationContext): RuleIssue[] {
  const timeIssues = validateTimeSelection(input.selection, context.rules, context.now);
  const attendeeIssues = validateAttendeeCount(input.attendeeCount, context.rooms);
  const issues = [...timeIssues, ...attendeeIssues, ...validateCustomerContact(input.customer)];

  const room = context.rooms.find((candidate) => candidate.id === input.roomId);
  if (!room) {
    issues.push(issue('room_required', 'room', 'เลือกห้องที่ต้องการจอง'));
    return issues;
  }

  const confirmed = toConfirmedSelection(input.selection);
  if (confirmed && timeIssues.length === 0 && attendeeIssues.length === 0) {
    issues.push(
      ...validateRoomChoice({
        room,
        selection: confirmed,
        attendeeCount: input.attendeeCount,
        bookings: context.bookings,
        rules: context.rules,
      }),
    );
  }
  return issues;
}
