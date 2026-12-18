import { describe, expect, it } from 'vitest';
import { at, makeBooking, minutes } from '../testing/fixtures';
import { businessRules as rules } from './businessRules';
import { buildStaffQueue, describeRoomNow, listBookingsOn } from './staffBoard';

const SATURDAY = '2026-12-19';

describe('buildStaffQueue', () => {
  it('เรียงรายการที่เลยเวลาก่อน ตามด้วยเคสรอเจ้าของร้าน แล้วจึงคำขอใหม่', () => {
    const bookings = [
      makeBooking({ id: 'SB-NEW1', date: '2026-12-20' }),
      makeBooking({ id: 'SB-OWN1', date: '2026-12-22', needsOwnerDecision: true }),
      makeBooking({ id: 'SB-LATE', status: 'confirmed', startMinute: minutes('09:00'), endMinute: minutes('10:00') }),
      makeBooking({ id: 'SB-DONE', status: 'checked_in', roomId: 'tab' }),
      makeBooking({ id: 'SB-GONE', status: 'cancelled', blocksAvailability: false, needsOwnerDecision: true }),
    ];
    const queue = buildStaffQueue(bookings, at(SATURDAY, '09:30'), rules);
    expect(queue.map((entry) => [entry.booking.id, entry.reason])).toEqual([
      ['SB-LATE', 'overdue'],
      ['SB-OWN1', 'owner_decision'],
      ['SB-NEW1', 'new_request'],
    ]);
  });

  it('คำขอที่เลยเวลาเริ่มแล้วยังไม่ยืนยันถือว่าเร่งด่วน', () => {
    const queue = buildStaffQueue([makeBooking()], at(SATURDAY, '10:00'), rules);
    expect(queue[0].reason).toBe('overdue');
  });

  it('ไม่มาตามนัดที่ยังกันห้องไว้อยู่ในคิวจนกว่าจะปล่อยห้องหรือหมดช่วงเวลาจอง', () => {
    const slot = { startMinute: minutes('13:00'), endMinute: minutes('15:00') };
    const held = makeBooking({ id: 'SB-HELD', status: 'no_show', blocksAvailability: true, ...slot });
    const released = makeBooking({ id: 'SB-FREE', status: 'no_show', blocksAvailability: false, roomId: 'tab', ...slot });

    const duringSlot = buildStaffQueue([held, released], at(SATURDAY, '13:40'), rules);
    expect(duringSlot.map((entry) => [entry.booking.id, entry.reason])).toEqual([['SB-HELD', 'held_room']]);
    expect(duringSlot[0].message).toContain('15:00');

    expect(buildStaffQueue([held, released], at(SATURDAY, '15:00'), rules)).toEqual([]);
  });
});

describe('describeRoomNow', () => {
  const bookings = [
    makeBooking({ id: 'SB-AM', startMinute: minutes('10:00'), endMinute: minutes('12:00') }),
    makeBooking({ id: 'SB-PM', startMinute: minutes('15:00'), endMinute: minutes('16:00') }),
    makeBooking({ id: 'SB-OFF', startMinute: minutes('13:00'), endMinute: minutes('14:00'), status: 'cancelled', blocksAvailability: false }),
  ];

  it('บอกว่าไม่ว่างถึงเวลาสิ้นสุดของรายการที่กำลังใช้ห้อง', () => {
    const state = describeRoomNow('shift', bookings, at(SATURDAY, '11:00'), rules);
    expect(state).toMatchObject({ state: 'busy', until: minutes('12:00') });
  });

  it('ห้องว่าง: บอกเวลาเริ่มของรายการถัดไป โดยไม่นับรายการที่ยกเลิก', () => {
    const state = describeRoomNow('shift', bookings, at(SATURDAY, '12:00'), rules);
    expect(state).toEqual({ state: 'free', nextStart: minutes('15:00') });
  });

  it('ห้องว่างถึงปิดร้านเมื่อไม่มีรายการถัดไป และห้องอื่นไม่ได้รับผล', () => {
    expect(describeRoomNow('shift', bookings, at(SATURDAY, '16:30'), rules)).toEqual({ state: 'free', nextStart: null });
    expect(describeRoomNow('tab', bookings, at(SATURDAY, '11:00'), rules)).toEqual({ state: 'free', nextStart: null });
  });

  it('ไม่มาตามนัดที่ยังกันห้องไว้ทำให้ห้องไม่ว่าง จนกว่าจะปล่อยห้อง', () => {
    const slot = { startMinute: minutes('13:00'), endMinute: minutes('15:00'), roomId: 'tab' };
    const held = makeBooking({ id: 'SB-HELD', status: 'no_show', blocksAvailability: true, ...slot });
    expect(describeRoomNow('tab', [held], at(SATURDAY, '13:40'), rules)).toMatchObject({ state: 'busy' });
    expect(describeRoomNow('tab', [{ ...held, blocksAvailability: false }], at(SATURDAY, '13:40'), rules)).toEqual({
      state: 'free',
      nextStart: null,
    });
  });

  it('นอกเวลาเปิดร้านหรือวันปิดถือว่าปิด', () => {
    expect(describeRoomNow('shift', bookings, at(SATURDAY, '08:00'), rules).state).toBe('closed');
    expect(describeRoomNow('shift', bookings, at(SATURDAY, '20:00'), rules).state).toBe('closed');
    expect(describeRoomNow('shift', bookings, at('2026-12-21', '11:00'), rules).state).toBe('closed');
  });
});

describe('สรุปรายวัน', () => {
  it('คัดเฉพาะวันที่เลือกและเรียงตามเวลาเริ่ม', () => {
    const bookings = [
      makeBooking({ id: 'SB-B', startMinute: minutes('14:00'), endMinute: minutes('15:00') }),
      makeBooking({ id: 'SB-A', startMinute: minutes('09:00'), endMinute: minutes('10:00') }),
      makeBooking({ id: 'SB-C', date: '2026-12-20' }),
    ];
    expect(listBookingsOn(SATURDAY, bookings).map((booking) => booking.id)).toEqual(['SB-A', 'SB-B']);
  });
});
