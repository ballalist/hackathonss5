import { describe, expect, it } from 'vitest';
import { at, atMs, makeBooking } from '../testing/fixtures';
import { businessRules as rules } from './businessRules';
import {
  BookingRuleError,
  applyBookingAction,
  getAttentionFlag,
  getCustomerCancelAvailability,
  getDisplayStatus,
  getStaffActionAvailability,
  includesLatestChange,
  isDepositRefundable,
} from './bookingStatus';
import type { Actor } from './types';

const SATURDAY = '2026-12-19';
const staff: Actor = { kind: 'staff', staffId: 'staff-morning' };
const customer: Actor = { kind: 'customer' };

describe('includesLatestChange', () => {
  const pending = makeBooking();
  const confirmAt = (time: string) =>
    applyBookingAction(
      pending,
      { type: 'confirm', depositReceived: true, note: '' },
      staff,
      atMs('2026-12-18', time),
      rules,
    );
  const sent = confirmAt('11:00');

  it('บันทึกแล้ว แม้มีคนแก้รายการต่อหลังจากนั้น', () => {
    const cancelledLater = applyBookingAction(
      sent,
      { type: 'cancel', reason: 'ลูกค้าแจ้งทาง LINE' },
      staff,
      atMs('2026-12-18', '11:05'),
      rules,
    );
    expect(includesLatestChange(sent, sent)).toBe(true);
    expect(includesLatestChange(cancelledLater, sent)).toBe(true);
  });

  it('ยังไม่บันทึก: ฉบับที่เก็บไว้เป็นฉบับเดิม เป็นการกดครั้งอื่น หรือเป็นคนละรายการ', () => {
    expect(includesLatestChange(pending, sent)).toBe(false);
    expect(includesLatestChange(confirmAt('11:01'), sent)).toBe(false);
    expect(includesLatestChange({ ...sent, id: 'SB-ZZZZ' }, sent)).toBe(false);
  });
});

describe('applyBookingAction', () => {
  it('ยืนยันคำขอ: เปลี่ยนสถานะ เพิ่ม revision และบันทึกผู้ทำในประวัติ', () => {
    const pending = makeBooking();
    const confirmed = applyBookingAction(
      pending,
      { type: 'confirm', depositReceived: true, note: '' },
      staff,
      atMs('2026-12-18', '11:00'),
      rules,
    );
    expect(confirmed.status).toBe('confirmed');
    expect(confirmed.depositReceived).toBe(true);
    expect(confirmed.revision).toBe(pending.revision + 1);
    expect(confirmed.history).toHaveLength(pending.history.length + 1);
    expect(confirmed.history[confirmed.history.length - 1]).toMatchObject({ type: 'confirmed', actor: staff });
    expect(pending.status).toBe('pending');
  });

  it('ยืนยันซ้ำไม่ได้', () => {
    const confirmed = makeBooking({ status: 'confirmed' });
    expect(() =>
      applyBookingAction(confirmed, { type: 'confirm', depositReceived: true, note: '' }, staff, 0, rules),
    ).toThrow(BookingRuleError);
  });

  it('ยกเลิกโดยร้านต้องมีเหตุผล และปล่อยห้องทันที', () => {
    const confirmed = makeBooking({ status: 'confirmed' });
    const nowMs = atMs('2026-12-18', '11:00');
    expect(() => applyBookingAction(confirmed, { type: 'cancel', reason: '  ' }, staff, nowMs, rules)).toThrow(
      BookingRuleError,
    );
    const cancelled = applyBookingAction(confirmed, { type: 'cancel', reason: 'ลูกค้าแจ้งทาง LINE' }, staff, nowMs, rules);
    expect(cancelled.status).toBe('cancelled');
    expect(cancelled.blocksAvailability).toBe(false);
  });

  it('บันทึกไม่มาตามนัด: ปล่อยห้องเฉพาะเมื่อพนักงานเลือก', () => {
    const confirmed = makeBooking({ status: 'confirmed' });
    const nowMs = atMs(SATURDAY, '10:20');
    const kept = applyBookingAction(confirmed, { type: 'no_show', note: '', releaseRoom: false }, staff, nowMs, rules);
    const released = applyBookingAction(confirmed, { type: 'no_show', note: '', releaseRoom: true }, staff, nowMs, rules);
    expect(kept.status).toBe('no_show');
    expect(kept.blocksAvailability).toBe(true);
    expect(released.blocksAvailability).toBe(false);
  });

  describe('ไม่มาตามนัดที่ยังกันห้องไว้', () => {
    const held = makeBooking({ status: 'no_show', blocksAvailability: true });
    const releasedNoShow = makeBooking({ status: 'no_show', blocksAvailability: false });

    it('ลูกค้ามาช้า: เช็กอินได้ตราบที่ยังอยู่ในช่วงเวลาจอง และประวัติบอกว่ามาหลังถูกบันทึกไม่มา', () => {
      const checkedIn = applyBookingAction(held, { type: 'check_in', note: '' }, staff, atMs(SATURDAY, '10:40'), rules);
      expect(checkedIn.status).toBe('checked_in');
      expect(checkedIn.blocksAvailability).toBe(true);
      expect(checkedIn.history[checkedIn.history.length - 1].detail).toContain('หลังบันทึกไม่มาตามนัด');

      expect(() =>
        applyBookingAction(held, { type: 'check_in', note: '' }, staff, atMs(SATURDAY, '12:00'), rules),
      ).toThrow(BookingRuleError);
    });

    it('ปล่อยห้องภายหลังได้: ห้องกลับมาว่าง สถานะยังเป็นไม่มาตามนัด และลงประวัติ', () => {
      const released = applyBookingAction(held, { type: 'release_room', note: 'โทรแล้วไม่รับ' }, staff, atMs(SATURDAY, '10:40'), rules);
      expect(released.status).toBe('no_show');
      expect(released.blocksAvailability).toBe(false);
      expect(released.history[released.history.length - 1]).toMatchObject({ type: 'room_released', actor: staff });
    });

    it('เมื่อปล่อยห้องแล้ว เช็กอินและปล่อยห้องซ้ำไม่ได้', () => {
      const nowMs = atMs(SATURDAY, '10:40');
      expect(() => applyBookingAction(releasedNoShow, { type: 'check_in', note: '' }, staff, nowMs, rules)).toThrow(
        'ปล่อยห้องไปแล้ว',
      );
      expect(() => applyBookingAction(releasedNoShow, { type: 'release_room', note: '' }, staff, nowMs, rules)).toThrow(
        BookingRuleError,
      );
    });

    it('ปล่อยห้องใช้กับรายการสถานะอื่นไม่ได้ และไม่มีให้ปล่อยเมื่อหมดช่วงเวลาจอง', () => {
      const confirmed = makeBooking({ status: 'confirmed' });
      expect(getStaffActionAvailability(confirmed, 'release_room', at(SATURDAY, '10:40'), rules).allowed).toBe(false);
      expect(getStaffActionAvailability(held, 'release_room', at(SATURDAY, '11:59'), rules).allowed).toBe(true);
      expect(getStaffActionAvailability(held, 'release_room', at(SATURDAY, '12:00'), rules).allowed).toBe(false);
    });
  });

  it('ส่งให้เจ้าของร้านตัดสินและบันทึกผลตัดสิน', () => {
    const pending = makeBooking();
    const escalated = applyBookingAction(pending, { type: 'escalate', note: 'ขอไม่วางมัดจำ' }, staff, 1, rules);
    expect(escalated.needsOwnerDecision).toBe(true);
    const decided = applyBookingAction(
      escalated,
      { type: 'owner_decide', note: 'รับได้' },
      { kind: 'staff', staffId: 'owner-nan' },
      2,
      rules,
    );
    expect(decided.needsOwnerDecision).toBe(false);
    expect(decided.history.map((event) => event.type)).toEqual(['created', 'escalated', 'owner_decided']);
  });

  it('ส่งให้เจ้าของร้านได้เฉพาะรายการที่ยังไม่จบและยังไม่ได้ส่ง ส่วนผลตัดสินบันทึกได้เฉพาะรายการที่รออยู่', () => {
    const escalate = { type: 'escalate', note: 'ขอส่วนลด' } as const;
    const decide = { type: 'owner_decide', note: 'ไม่รับ' } as const;
    const owner: Actor = { kind: 'staff', staffId: 'owner-nan' };

    for (const closed of [
      makeBooking({ status: 'cancelled', blocksAvailability: false }),
      makeBooking({ status: 'checked_in' }),
      makeBooking({ status: 'no_show' }),
    ]) {
      expect(() => applyBookingAction(closed, escalate, staff, 1, rules)).toThrow(BookingRuleError);
    }
    expect(() => applyBookingAction(makeBooking({ needsOwnerDecision: true }), escalate, staff, 1, rules)).toThrow(
      'รอเจ้าของร้านตัดสินอยู่แล้ว',
    );
    expect(() => applyBookingAction(makeBooking(), decide, owner, 1, rules)).toThrow(BookingRuleError);
  });

  it('ลูกค้ายกเลิกเองได้ก่อนเวลาเริ่มเท่านั้น', () => {
    const confirmed = makeBooking({ status: 'confirmed' });
    const before = applyBookingAction(confirmed, { type: 'cancel', reason: '' }, customer, atMs(SATURDAY, '09:59'), rules);
    expect(before.status).toBe('cancelled');
    expect(() =>
      applyBookingAction(confirmed, { type: 'cancel', reason: '' }, customer, atMs(SATURDAY, '10:00'), rules),
    ).toThrow(BookingRuleError);
  });
});

describe('getStaffActionAvailability', () => {
  const confirmed = makeBooking({ status: 'confirmed' });

  it('เช็กอินได้ตั้งแต่ 15 นาทีก่อนเวลาเริ่มจนถึงก่อนเวลาสิ้นสุด', () => {
    const check = (time: string, date = SATURDAY) =>
      getStaffActionAvailability(confirmed, 'check_in', at(date, time), rules).allowed;
    expect(check('09:44')).toBe(false);
    expect(check('09:45')).toBe(true);
    expect(check('11:59')).toBe(true);
    expect(check('12:00')).toBe(false);
    expect(check('10:00', '2026-12-18')).toBe(false);
  });

  it('บอกเวลาที่เริ่มเช็กอินได้เมื่อยังไม่ถึงเวลา', () => {
    const availability = getStaffActionAvailability(confirmed, 'check_in', at(SATURDAY, '09:00'), rules);
    expect(availability.reason).toContain('09:45');
  });

  it('บันทึกไม่มาตามนัดได้เมื่อเลยเวลาเริ่ม 15 นาที', () => {
    const check = (time: string) => getStaffActionAvailability(confirmed, 'no_show', at(SATURDAY, time), rules).allowed;
    expect(check('10:14')).toBe(false);
    expect(check('10:15')).toBe(true);
  });

  it('คำขอที่เลยเวลาเริ่มยังยืนยันได้ แต่เมื่อหมดช่วงเวลาจองแล้วยืนยันไม่ได้ ต้องยกเลิกแทน', () => {
    const pending = makeBooking();
    expect(getStaffActionAvailability(pending, 'confirm', at(SATURDAY, '10:40'), rules).allowed).toBe(true);

    const afterEnd = getStaffActionAvailability(pending, 'confirm', at(SATURDAY, '12:00'), rules);
    expect(afterEnd.allowed).toBe(false);
    expect(afterEnd.reason).toContain('ยกเลิก');
    expect(getStaffActionAvailability(pending, 'cancel', at(SATURDAY, '12:00'), rules).allowed).toBe(true);
  });

  it('คำขอที่ยังรอยืนยันเช็กอินหรือบันทึกไม่มาตามนัดไม่ได้', () => {
    const pending = makeBooking();
    const now = at(SATURDAY, '10:30');
    expect(getStaffActionAvailability(pending, 'check_in', now, rules).allowed).toBe(false);
    expect(getStaffActionAvailability(pending, 'no_show', now, rules).allowed).toBe(false);
    expect(getStaffActionAvailability(pending, 'confirm', now, rules).allowed).toBe(true);
    expect(getStaffActionAvailability(pending, 'cancel', now, rules).allowed).toBe(true);
  });
});

describe('สถานะที่คำนวณจากเวลา', () => {
  it('หลังเช็กอินและเลยเวลาสิ้นสุด แสดงเป็นใช้ห้องเสร็จแล้ว', () => {
    const checkedIn = makeBooking({ status: 'checked_in' });
    expect(getDisplayStatus(checkedIn, at(SATURDAY, '11:00'))).toBe('checked_in');
    expect(getDisplayStatus(checkedIn, at(SATURDAY, '12:00'))).toBe('completed');
  });

  it('เตือนรายการที่เลยเวลาแล้วยังค้างสถานะ', () => {
    const now = at(SATURDAY, '10:20');
    expect(getAttentionFlag(makeBooking(), now, rules)?.kind).toBe('request_past_start');
    expect(getAttentionFlag(makeBooking({ status: 'confirmed' }), now, rules)?.kind).toBe('overdue_check_in');
    expect(getAttentionFlag(makeBooking({ status: 'checked_in' }), now, rules)).toBeNull();
    expect(getAttentionFlag(makeBooking({ status: 'confirmed' }), at(SATURDAY, '10:10'), rules)).toBeNull();
  });

  it('คืนมัดจำเมื่อยกเลิกล่วงหน้าอย่างน้อย 24 ชั่วโมง', () => {
    const booking = makeBooking({ status: 'confirmed', depositReceived: true });
    expect(isDepositRefundable(booking, atMs('2026-12-18', '10:00'), rules)).toBe(true);
    expect(isDepositRefundable(booking, atMs('2026-12-18', '10:01'), rules)).toBe(false);
  });

  it('ลูกค้ายกเลิกรายการที่เช็กอินแล้วไม่ได้', () => {
    const checkedIn = makeBooking({ status: 'checked_in' });
    expect(getCustomerCancelAvailability(checkedIn, at('2026-12-18', '10:00')).allowed).toBe(false);
  });
});
