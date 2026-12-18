import { describe, expect, it } from 'vitest';
import { rooms } from '../data/rooms';
import { FRIDAY_10AM, makeBooking, minutes } from '../testing/fixtures';
import { businessRules as rules } from './businessRules';
import {
  type RuleCode,
  evaluateRoom,
  validateAttendeeCount,
  validateBookingRequest,
  validateCustomerContact,
  validateRoomChoice,
  validateTimeSelection,
} from './bookingValidation';
import type { TimeSelection } from './types';

const SATURDAY = '2026-12-19';
const shiftRoom = rooms.find((room) => room.id === 'shift')!;

function selection(overrides: Partial<TimeSelection> = {}): TimeSelection {
  return { date: SATURDAY, startMinute: minutes('13:00'), durationMinutes: 120, ...overrides };
}

function codes(selectionToCheck: TimeSelection, now = FRIDAY_10AM): RuleCode[] {
  return validateTimeSelection(selectionToCheck, rules, now).map((item) => item.code);
}

describe('validateTimeSelection', () => {
  it('ผ่านเมื่อวัน เวลา และระยะเวลาอยู่ในกติกา', () => {
    expect(codes(selection())).toEqual([]);
  });

  it('ปฏิเสธวันปิดประจำสัปดาห์ พร้อมบอกชื่อวัน', () => {
    const issues = validateTimeSelection(selection({ date: '2026-12-21' }), rules, FRIDAY_10AM);
    expect(issues.map((item) => item.code)).toEqual(['date_closed']);
    expect(issues[0].message).toContain('จันทร์');
  });

  it('ปฏิเสธวันหยุดพิเศษ พร้อมบอกเหตุผล', () => {
    const issues = validateTimeSelection(selection({ date: '2026-12-31' }), rules, FRIDAY_10AM);
    expect(issues.map((item) => item.code)).toEqual(['date_closed']);
    expect(issues[0].message).toContain('หยุดสิ้นปี');
  });

  it('ปฏิเสธวันที่ผ่านมาแล้วและวันที่ไม่มีจริง', () => {
    expect(codes(selection({ date: '2026-12-17' }))).toEqual(['date_in_past']);
    expect(codes(selection({ date: '2026-02-30' }))).toEqual(['date_invalid']);
    expect(codes(selection({ date: '' }))).toEqual(['date_required']);
  });

  it('จองล่วงหน้าได้ถึงวันสุดท้ายของระยะที่กำหนด และไม่เกินกว่านั้น', () => {
    expect(codes(selection({ date: '2027-01-17' }))).toEqual([]);
    expect(codes(selection({ date: '2027-01-18' }))).toEqual(['date_beyond_horizon']);
  });

  it('ปฏิเสธเวลาเริ่มนอกเวลาเปิดร้าน', () => {
    expect(codes(selection({ startMinute: minutes('08:30') }))).toEqual(['start_outside_hours']);
    expect(codes(selection({ startMinute: minutes('20:00') }))).toEqual(['start_outside_hours']);
  });

  it('ปฏิเสธเวลาเริ่มที่ไม่ลงรอบ พร้อมยกตัวอย่างรอบที่ใกล้ที่สุด', () => {
    const issues = validateTimeSelection(selection({ startMinute: minutes('13:10') }), rules, FRIDAY_10AM);
    expect(issues.map((item) => item.code)).toEqual(['start_off_slot']);
    expect(issues[0].message).toContain('13:00');
    expect(issues[0].message).toContain('13:30');
  });

  it('ปฏิเสธระยะเวลาที่สั้นไป ยาวไป หรือไม่ลงขั้น', () => {
    expect(codes(selection({ durationMinutes: 30 }))).toEqual(['duration_too_short']);
    expect(codes(selection({ durationMinutes: 270 }))).toEqual(['duration_too_long']);
    expect(codes(selection({ durationMinutes: 75 }))).toEqual(['duration_off_step']);
  });

  it('ปฏิเสธการจองที่จบหลังเวลาปิดร้าน แต่ยอมให้จบตรงเวลาปิดพอดี', () => {
    expect(codes(selection({ startMinute: minutes('19:00'), durationMinutes: 120 }))).toEqual(['end_after_close']);
    expect(codes(selection({ startMinute: minutes('18:00'), durationMinutes: 120 }))).toEqual([]);
  });

  it('ปฏิเสธเวลาของวันนี้ที่ผ่านไปแล้วหรือเท่ากับเวลาปัจจุบัน', () => {
    const today = FRIDAY_10AM.date;
    expect(codes(selection({ date: today, startMinute: minutes('09:30') }))).toEqual(['start_in_past']);
    expect(codes(selection({ date: today, startMinute: minutes('10:00') }))).toEqual(['start_in_past']);
    expect(codes(selection({ date: today, startMinute: minutes('10:30') }))).toEqual([]);
  });

  it('แจ้งทุกช่องที่ยังไม่ได้เลือก', () => {
    expect(codes({ date: SATURDAY, startMinute: null, durationMinutes: null })).toEqual([
      'start_required',
      'duration_required',
    ]);
  });
});

describe('validateAttendeeCount', () => {
  it('ต้องเป็นจำนวนเต็มบวกและไม่เกินห้องที่ใหญ่ที่สุด', () => {
    expect(validateAttendeeCount(4, rooms)).toEqual([]);
    expect(validateAttendeeCount(0, rooms).map((item) => item.code)).toEqual(['attendees_invalid']);
    expect(validateAttendeeCount(2.5, rooms).map((item) => item.code)).toEqual(['attendees_invalid']);
    expect(validateAttendeeCount(17, rooms).map((item) => item.code)).toEqual(['attendees_over_capacity']);
  });
});

describe('validateRoomChoice', () => {
  const existing = makeBooking({ startMinute: minutes('10:00'), endMinute: minutes('12:00') });

  function roomCodes(start: string, durationMinutes: number, bookings = [existing], attendeeCount = 4) {
    return validateRoomChoice({
      room: shiftRoom,
      selection: { date: SATURDAY, startMinute: minutes(start), durationMinutes },
      attendeeCount,
      bookings,
      rules,
    }).map((item) => item.code);
  }

  it('ปฏิเสธเวลาที่ทับกับการจองเดิมในห้องเดียวกัน', () => {
    expect(roomCodes('11:00', 60)).toEqual(['room_conflict']);
    expect(roomCodes('09:00', 240)).toEqual(['room_conflict']);
  });

  it('ปฏิเสธการจองที่ติดกันโดยไม่เว้นเวลาเตรียมห้อง', () => {
    expect(roomCodes('12:00', 60)).toEqual(['room_buffer']);
    expect(roomCodes('09:00', 60)).toEqual(['room_buffer']);
  });

  it('ยอมรับเมื่อเว้นเวลาเตรียมห้องครบ', () => {
    expect(roomCodes('12:30', 60)).toEqual([]);
  });

  it('รายการที่ยกเลิกหรือปล่อยห้องแล้วไม่กันห้อง', () => {
    const released = makeBooking({ status: 'cancelled', blocksAvailability: false });
    expect(roomCodes('10:00', 120, [released])).toEqual([]);
  });

  it('การจองของห้องอื่นหรือวันอื่นไม่เกี่ยวข้อง', () => {
    const otherRoom = makeBooking({ roomId: 'tab' });
    const otherDay = makeBooking({ date: '2026-12-20' });
    expect(roomCodes('10:00', 120, [otherRoom, otherDay])).toEqual([]);
  });

  it('ปฏิเสธเมื่อจำนวนคนเกินความจุของห้อง', () => {
    expect(roomCodes('14:00', 60, [], 7)).toEqual(['attendees_over_capacity']);
  });
});

describe('evaluateRoom', () => {
  it('เสนอเวลาอื่นที่ว่างเมื่อช่วงที่เลือกไม่ว่าง', () => {
    const existing = makeBooking({ startMinute: minutes('10:00'), endMinute: minutes('12:00') });
    const result = evaluateRoom({
      room: shiftRoom,
      selection: { date: SATURDAY, startMinute: minutes('11:00'), durationMinutes: 60 },
      attendeeCount: 4,
      bookings: [existing],
      rules,
      now: FRIDAY_10AM,
    });
    expect(result.status).toBe('unavailable');
    if (result.status !== 'unavailable') return;
    expect(result.alternativeStarts).toContain(minutes('12:30'));
    expect(result.alternativeStarts).not.toContain(minutes('12:00'));
    expect(result.alternativeStarts).not.toContain(minutes('09:00'));
    expect(result.alternativeStarts).not.toContain(minutes('19:30'));
  });

  it('เวลาอื่นที่เสนอคือหกค่าที่ใกล้เวลาที่ขอที่สุด ทั้งก่อนและหลัง เรียงตามเวลา', () => {
    const existing = makeBooking({ startMinute: minutes('16:00'), endMinute: minutes('18:00') });
    const result = evaluateRoom({
      room: shiftRoom,
      selection: { date: SATURDAY, startMinute: minutes('17:00'), durationMinutes: 60 },
      attendeeCount: 4,
      bookings: [existing],
      rules,
      now: FRIDAY_10AM,
    });
    if (result.status !== 'unavailable') throw new Error('ห้องควรไม่ว่าง');
    expect(result.alternativeStarts).toEqual(
      ['13:00', '13:30', '14:00', '14:30', '18:30', '19:00'].map((time) => minutes(time)),
    );
  });
});

describe('validateCustomerContact', () => {
  it('ต้องมีชื่อที่ไม่ใช่ช่องว่างล้วน (รวม Tab และขึ้นบรรทัดใหม่)', () => {
    const blankNames = ['', '   ', '\t', '\n '];
    for (const name of blankNames) {
      const found = validateCustomerContact({ name, phone: '0812345678', lineName: '' }).map((item) => item.code);
      expect(found).toEqual(['name_required']);
    }
  });

  it('ตรวจรูปแบบเบอร์โทร โดยยอมให้เว้นวรรคหรือขีดคั่น', () => {
    const check = (phone: string) =>
      validateCustomerContact({ name: 'คุณกานต์', phone, lineName: '' }).map((item) => item.code);
    expect(check('081 234 5678')).toEqual([]);
    expect(check('02-123-4567')).toEqual([]);
    expect(check('')).toEqual(['phone_required']);
    expect(check('12345')).toEqual(['phone_invalid']);
  });
});

describe('validateBookingRequest', () => {
  it('รวมผลตรวจเวลา ลูกค้า และห้องในครั้งเดียว', () => {
    const existing = makeBooking();
    const issues = validateBookingRequest(
      {
        roomId: 'shift',
        selection: { date: SATURDAY, startMinute: minutes('11:00'), durationMinutes: 60 },
        attendeeCount: 4,
        customer: { name: '', phone: '0812345678', lineName: '' },
        note: '',
        channel: 'web',
      },
      { rooms, bookings: [existing], rules, now: FRIDAY_10AM },
    );
    expect(issues.map((item) => item.code)).toEqual(['name_required', 'room_conflict']);
  });

  it('ไม่ตรวจเวลาชนเมื่อช่วงเวลายังไม่ถูกต้อง', () => {
    const issues = validateBookingRequest(
      {
        roomId: 'shift',
        selection: { date: '2026-12-21', startMinute: minutes('11:00'), durationMinutes: 60 },
        attendeeCount: 4,
        customer: { name: 'คุณกานต์', phone: '0812345678', lineName: '' },
        note: '',
        channel: 'web',
      },
      { rooms, bookings: [], rules, now: FRIDAY_10AM },
    );
    expect(issues.map((item) => item.code)).toEqual(['date_closed']);
  });
});
