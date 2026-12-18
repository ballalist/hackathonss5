import type { IsoDate, MinuteOfDay, ShopDateTime } from './types';

/**
 * ร้านอยู่ในเขตเวลา Asia/Bangkok (UTC+7 ไม่มี daylight saving)
 * ทุกการคำนวณใช้ offset คงที่ จึงได้ผลเท่ากันไม่ว่าอุปกรณ์ของผู้ใช้อยู่เขตเวลาใด
 */
const SHOP_UTC_OFFSET_MS = 7 * 60 * 60 * 1000;
const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;

export const WEEKDAY_NAMES = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'];
export const WEEKDAY_SHORT = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const MONTH_NAMES = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];
const MONTH_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const BUDDHIST_ERA_OFFSET = 543;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function dateToUtcMs(date: IsoDate): number {
  const [year, month, day] = date.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

function utcMsToDate(ms: number): IsoDate {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

function dateParts(date: IsoDate): { year: number; month: number; day: number; weekday: number } {
  const d = new Date(dateToUtcMs(date));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate(), weekday: d.getUTCDay() };
}

/** ตรวจว่าเป็นวันที่จริงในรูปแบบ YYYY-MM-DD (เช่น 2026-02-30 ไม่ผ่าน) */
export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return utcMsToDate(dateToUtcMs(value)) === value;
}

export function toShopDateTime(epochMs: number): ShopDateTime {
  const shifted = new Date(epochMs + SHOP_UTC_OFFSET_MS);
  return {
    date: utcMsToDate(shifted.getTime()),
    minute: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
  };
}

export function fromShopDateTime({ date, minute }: ShopDateTime): number {
  return dateToUtcMs(date) + minute * MS_PER_MINUTE - SHOP_UTC_OFFSET_MS;
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return utcMsToDate(dateToUtcMs(date) + days * MS_PER_DAY);
}

/** จำนวนวันจาก from ถึง to (ค่าบวกเมื่อ to อยู่หลัง from) */
export function diffInDays(from: IsoDate, to: IsoDate): number {
  return Math.round((dateToUtcMs(to) - dateToUtcMs(from)) / MS_PER_DAY);
}

/** 0 = อาทิตย์ ... 6 = เสาร์ */
export function weekdayOf(date: IsoDate): number {
  return dateParts(date).weekday;
}

/** true เมื่อ now ยังไม่ถึง (date, minute) */
export function isBefore(now: ShopDateTime, date: IsoDate, minute: MinuteOfDay): boolean {
  return now.date < date || (now.date === date && now.minute < minute);
}

export function formatTime(minute: MinuteOfDay): string {
  return `${pad2(Math.floor(minute / 60))}:${pad2(minute % 60)}`;
}

/** แปลง "HH:MM" เป็นนาทีของวัน คืน null เมื่อรูปแบบไม่ถูกต้อง */
export function parseTime(value: string): MinuteOfDay | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function formatTimeRange(startMinute: MinuteOfDay, endMinute: MinuteOfDay): string {
  return `${formatTime(startMinute)}–${formatTime(endMinute)}`;
}

export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours > 0 && rest > 0) return `${hours} ชม. ${rest} นาที`;
  if (hours > 0) return `${hours} ชม.`;
  return `${rest} นาที`;
}

/** รูปย่อสำหรับปุ่มเลือก เช่น 90 นาที = "1.5 ชม." */
export function formatHours(minutes: number): string {
  return `${minutes / 60} ชม.`;
}

/** ส่วนประกอบของวันที่สำหรับปุ่มเลือกวันแบบย่อ */
export function describeDate(date: IsoDate): { weekdayShort: string; day: number; monthShort: string } {
  const { month, day, weekday } = dateParts(date);
  return { weekdayShort: WEEKDAY_SHORT[weekday], day, monthShort: MONTH_SHORT[month] };
}

/** วันศุกร์ที่ 18 ธันวาคม 2569 */
export function formatDateLong(date: IsoDate): string {
  const { year, month, day, weekday } = dateParts(date);
  return `วัน${WEEKDAY_NAMES[weekday]}ที่ ${day} ${MONTH_NAMES[month]} ${year + BUDDHIST_ERA_OFFSET}`;
}

/** ศ. 18 ธ.ค. 2569 */
export function formatDateMedium(date: IsoDate): string {
  const { year, month, day, weekday } = dateParts(date);
  return `${WEEKDAY_SHORT[weekday]} ${day} ${MONTH_SHORT[month]} ${year + BUDDHIST_ERA_OFFSET}`;
}

/** 18 ธ.ค. */
export function formatDateShort(date: IsoDate): string {
  const { month, day } = dateParts(date);
  return `${day} ${MONTH_SHORT[month]}`;
}

/** 18 ธ.ค. 10:32 (เวลาร้าน) */
export function formatTimestamp(epochMs: number): string {
  const { date, minute } = toShopDateTime(epochMs);
  return `${formatDateShort(date)} ${formatTime(minute)}`;
}
