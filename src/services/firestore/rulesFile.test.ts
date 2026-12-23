import { describe, expect, it } from 'vitest';
import rulesText from '../../../firestore.rules?raw';
import { rooms } from '../../data/rooms';
import { staffMembers } from '../../data/staff';
import { demoStaffAccounts } from '../../data/staffAccounts';
import { businessRules } from '../../domain/businessRules';
import { formatTime } from '../../domain/time';
import { staffKeyHashFor } from './bookingDoc';
import { cellGridFor } from './roomDay';

/**
 * firestore.rules นำเข้าโค้ดไม่ได้ ค่าคงที่จึงมีสองที่ ชุดนี้ฟ้องเมื่อแก้ที่เดียว
 * (ฐานข้อมูลจะปฏิเสธการจองที่หน้าเว็บบอกว่าทำได้ หรือยอมให้จองนอกกติกาใหม่)
 */
const rules = rulesText.replace(/\r\n/g, '\n');

/** เนื้อหาของ function ชื่อนี้ในไฟล์กติกา */
function bodyOf(name: string): string {
  const match = new RegExp(`function ${name}\\(\\) \\{\\n([\\s\\S]*?)\\n    \\}`).exec(rules);
  if (!match) throw new Error(`ไม่พบ function ${name} ใน firestore.rules`);
  return match[1];
}

function quotedStrings(text: string): string[] {
  return [...text.matchAll(/'([^']*)'/g)].map((match) => match[1]);
}

/** ค่าใน map ที่ function ชื่อนี้คืน เช่น {'tab': 4, 'shift': 6} */
function numbersByKey(name: string): Record<string, number> {
  return Object.fromEntries([...bodyOf(name).matchAll(/'(\w+)': (\d+)/g)].map(([, key, value]) => [key, Number(value)]));
}

describe('ค่าคงที่ใน firestore.rules ตรงกับโค้ด', () => {
  it('ห้อง ความจุ และราคา', () => {
    expect(numbersByKey('roomCapacity')).toEqual(Object.fromEntries(rooms.map((room) => [room.id, room.capacity])));
    expect(numbersByKey('roomPricePerHour')).toEqual(Object.fromEntries(rooms.map((room) => [room.id, room.pricePerHour])));
  });

  it('เวลาเปิดร้านและกติกาการจอง', () => {
    const constants = [...rules.matchAll(/function (\w+)\(\) \{ return (\d+); \}/g)];
    expect(Object.fromEntries(constants.map(([, name, value]) => [name, Number(value)]))).toEqual({
      openMinute: businessRules.openMinute,
      closeMinute: businessRules.closeMinute,
      slotMinutes: businessRules.slotMinutes,
      minDurationMinutes: businessRules.minDurationMinutes,
      maxDurationMinutes: businessRules.maxDurationMinutes,
      durationStepMinutes: businessRules.durationStepMinutes,
      bufferMinutes: businessRules.bufferMinutes,
      maxAdvanceDays: businessRules.maxAdvanceDays,
      checkInOpensMinutesBefore: businessRules.checkInOpensMinutesBefore,
      noShowGraceMinutes: businessRules.noShowGraceMinutes,
    });
  });

  it('วันหยุดของร้าน', () => {
    const weekdays = [...bodyOf('closedWeekdays').matchAll(/\d+/g)].map(([day]) => Number(day));
    // กติกาของ Firestore นับ 1 = จันทร์ ... 7 = อาทิตย์ ส่วนโค้ดนับ 0 = อาทิตย์ ... 6 = เสาร์
    expect(weekdays.map((day) => day % 7)).toEqual(businessRules.closedWeekdays);
    expect(quotedStrings(bodyOf('closedDates'))).toEqual(businessRules.closedDates.map(({ date }) => date));
  });

  it('มัดจำครึ่งหนึ่งของราคา ปัดขึ้น', () => {
    expect(businessRules.depositRate).toBe(0.5);
    expect(rules).toContain('(booking.depositAmount * 2 - booking.totalPrice) in [0, 1]');
  });

  it('ช่องเวลาของตารางห้องว่าง ครอบคลุมถึงเวลาเตรียมห้องหลังปิดร้าน', () => {
    const { cellMinutes, bufferMinutes } = cellGridFor(businessRules);
    const expected: string[] = [];
    for (let minute = businessRules.openMinute; minute < businessRules.closeMinute + bufferMinutes; minute += cellMinutes) {
      expected.push(formatTime(minute));
    }
    expect(quotedStrings(bodyOf('dayCells'))[0].split(' ')).toEqual(expected);
    expect(rules).toContain(`(booking.startMinute - openMinute()) / ${cellMinutes}`);
    expect(rules).toContain(`(booking.endMinute + bufferMinutes() - openMinute()) / ${cellMinutes}`);
  });

  it('บัญชีพนักงานทุกบัญชี และเจ้าของร้านเท่านั้นที่บันทึกผลตัดสินได้', () => {
    const inRules = Object.fromEntries(
      [...bodyOf('staffKeyHashes').matchAll(/'([\w-]+)': '([0-9a-f]{64})'/g)].map(([, id, hash]) => [id, hash]),
    );
    const expected = Object.fromEntries(
      demoStaffAccounts.map((account) => [account.staffId, staffKeyHashFor(account.username, account.password)]),
    );
    expect(inRules).toEqual(expected);

    const owners = staffMembers.filter((member) => member.role === 'owner').map((member) => member.id);
    expect(owners).toHaveLength(1);
    expect(rules).toContain(`event.actor.staffId == '${owners[0]}'`);
  });

  it('ไม่มีรหัสผ่านหรือตัวพิสูจน์รหัสผ่านอยู่ในไฟล์กติกา', () => {
    demoStaffAccounts.forEach(({ password }) => expect(rules.includes(password)).toBe(false));
  });
});
