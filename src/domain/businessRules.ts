import type { IsoDate, MinuteOfDay, Shift, ShopDateTime } from './types';
import { addDays, weekdayOf } from './time';

export interface SpecialClosure {
  date: IsoDate;
  label: string;
}

export interface BusinessRules {
  openMinute: MinuteOfDay;
  closeMinute: MinuteOfDay;
  /** วันหยุดประจำสัปดาห์ 0 = อาทิตย์ ... 6 = เสาร์ */
  closedWeekdays: number[];
  closedDates: SpecialClosure[];
  /** เวลาเริ่มต้องลงรอบทุกกี่นาที */
  slotMinutes: number;
  minDurationMinutes: number;
  maxDurationMinutes: number;
  durationStepMinutes: number;
  /** เวลาเว้นระหว่างสองการจองในห้องเดียวกันเพื่อเตรียมห้อง */
  bufferMinutes: number;
  /** จองล่วงหน้าได้ไกลสุดกี่วันนับจากวันนี้ */
  maxAdvanceDays: number;
  /** สัดส่วนมัดจำต่อราคารวม 0 = ไม่เก็บมัดจำ */
  depositRate: number;
  /** ยกเลิกก่อนเวลาเริ่มอย่างน้อยกี่ชั่วโมงจึงได้มัดจำคืน */
  freeCancelHours: number;
  checkInOpensMinutesBefore: number;
  noShowGraceMinutes: number;
  /** เวลาเปลี่ยนกะเช้าเป็นกะบ่าย */
  shiftChangeMinute: MinuteOfDay;
}

/**
 * กติกาการจองทั้งหมดที่ต้นแบบนี้ใช้ รวมไว้ที่เดียว แก้ค่าที่นี่แล้วทั้ง UI และการตรวจจะเปลี่ยนตาม
 *
 * สถานะของค่า: พี่แนนยังไม่ได้ยืนยันตัวเลขเหล่านี้ในการสัมภาษณ์ Season 1
 * จึงเป็นสมมติฐานสำหรับต้นแบบ (รายการ A01-A12 ใน requirements.ts) เมื่อได้คำตอบจริงให้แก้ไฟล์นี้ไฟล์เดียว
 */
export const businessRules: BusinessRules = {
  openMinute: 9 * 60,
  closeMinute: 20 * 60,
  closedWeekdays: [1],
  closedDates: [
    { date: '2026-12-31', label: 'หยุดสิ้นปี' },
    { date: '2027-01-01', label: 'หยุดวันขึ้นปีใหม่' },
  ],
  slotMinutes: 30,
  minDurationMinutes: 60,
  maxDurationMinutes: 240,
  durationStepMinutes: 30,
  bufferMinutes: 15,
  maxAdvanceDays: 30,
  depositRate: 0.5,
  freeCancelHours: 24,
  checkInOpensMinutesBefore: 15,
  noShowGraceMinutes: 15,
  shiftChangeMinute: 14 * 60 + 30,
};

export type Closure = { kind: 'weekly'; weekday: number } | { kind: 'special'; label: string };

/** คืนเหตุผลที่ร้านปิดในวันนั้น หรือ null ถ้าเปิด */
export function getClosure(date: IsoDate, rules: BusinessRules): Closure | null {
  const special = rules.closedDates.find((closure) => closure.date === date);
  if (special) return { kind: 'special', label: special.label };
  const weekday = weekdayOf(date);
  return rules.closedWeekdays.includes(weekday) ? { kind: 'weekly', weekday } : null;
}

export function isOpenOn(date: IsoDate, rules: BusinessRules): boolean {
  return getClosure(date, rules) === null;
}

/** ร้านเปิดอยู่ในนาทีนี้หรือไม่ */
export function isOpenAt(now: ShopDateTime, rules: BusinessRules): boolean {
  return isOpenOn(now.date, rules) && now.minute >= rules.openMinute && now.minute < rules.closeMinute;
}

/** หาวันเปิดทำการที่ใกล้ที่สุดโดยเริ่มจาก from (รวม from) ไปข้างหน้าหรือย้อนหลัง */
export function findOpenDate(from: IsoDate, rules: BusinessRules, step: 1 | -1 = 1): IsoDate {
  let date = from;
  for (let attempts = 0; attempts < 60 && !isOpenOn(date, rules); attempts += 1) {
    date = addDays(date, step);
  }
  return date;
}

/** วันสุดท้ายของระยะจองล่วงหน้า ใช้เป็นขอบเขตของปฏิทิน อาจตรงกับวันปิดร้าน */
export function latestBookableDate(today: IsoDate, rules: BusinessRules): IsoDate {
  return addDays(today, rules.maxAdvanceDays);
}

/** วันสุดท้ายที่จองได้จริง: วันเปิดร้านวันสุดท้ายในระยะจองล่วงหน้า ใช้เมื่อบอกผู้ใช้ว่าจองได้ถึงวันไหน */
export function lastOpenBookableDate(today: IsoDate, rules: BusinessRules): IsoDate {
  return findOpenDate(latestBookableDate(today, rules), rules, -1);
}

/** เวลาเริ่มทุกค่าที่ลงรอบและอยู่ในเวลาเปิดร้าน */
export function listStartMinutes(rules: BusinessRules): MinuteOfDay[] {
  const starts: MinuteOfDay[] = [];
  for (let minute = rules.openMinute; minute < rules.closeMinute; minute += rules.slotMinutes) {
    starts.push(minute);
  }
  return starts;
}

export function listDurations(rules: BusinessRules): number[] {
  const durations: number[] = [];
  for (let d = rules.minDurationMinutes; d <= rules.maxDurationMinutes; d += rules.durationStepMinutes) {
    durations.push(d);
  }
  return durations;
}

export function shiftAt(minute: MinuteOfDay, rules: BusinessRules): Shift {
  return minute < rules.shiftChangeMinute ? 'morning' : 'afternoon';
}
