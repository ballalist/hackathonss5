import type { BusinessRules } from '../../domain/businessRules';
import { formatBaht } from '../../domain/pricing';
import { WEEKDAY_NAMES, formatDateMedium, formatDuration, formatTimeRange } from '../../domain/time';
import type { IsoDate, Room } from '../../domain/types';

/**
 * ข้อความของหน้าแรกที่ขึ้นกับข้อมูลห้องและกติกา
 * สร้างจากข้อมูลชุดเดียวกับที่หน้าจองใช้ตรวจ ตัวเลขบนหน้าแรกจึงตรงกับหน้าจองเสมอ
 */

/** ช่วงความจุของห้องทั้งหมด เช่น "4–16 คน" */
export function describeCapacityRange(rooms: Room[]): string {
  const capacities = rooms.map((room) => room.capacity);
  const smallest = Math.min(...capacities);
  const largest = Math.max(...capacities);
  return smallest === largest ? `${largest} คน` : `${smallest}–${largest} คน`;
}

export interface HeroStat {
  value: string;
  label: string;
}

/** ตัวเลขสรุปใต้หัวข้อของหน้าแรก */
export function listHeroStats(rooms: Room[]): HeroStat[] {
  return [
    { value: `${rooms.length} ห้อง`, label: 'เลือกตามขนาดทีม' },
    { value: describeCapacityRange(rooms), label: 'ความจุต่อห้อง' },
    { value: formatBaht(Math.min(...rooms.map((room) => room.pricePerHour))), label: 'ราคาเริ่มต้นต่อชั่วโมง' },
  ];
}

/** คำอธิบายใต้หัวข้อของส่วนห้องประชุม */
export function describeRoomOffer(rooms: Room[], rules: BusinessRules): string {
  const shortest = formatDuration(rules.minDurationMinutes);
  const longest = formatDuration(rules.maxDurationMinutes);
  return `มี ${rooms.length} ห้อง รองรับ ${describeCapacityRange(rooms)} คิดราคาเป็นรายชั่วโมง จองได้ครั้งละ ${shortest} ถึง ${longest}`;
}

export interface OpeningHours {
  /** ช่วงเวลาเปิดของวันทำการ เช่น "09:00–20:00 น." */
  hours: string;
  /** วันหยุดประจำสัปดาห์ เช่น "ปิดทุกวันจันทร์" หรือ "เปิดทุกวัน" */
  weeklyClosure: string;
  /** วันหยุดพิเศษตั้งแต่วันนี้เป็นต้นไป */
  upcomingClosures: string[];
}

export function describeOpeningHours(rules: BusinessRules, today: IsoDate): OpeningHours {
  const closedDays = rules.closedWeekdays.map((weekday) => WEEKDAY_NAMES[weekday]);
  return {
    hours: `${formatTimeRange(rules.openMinute, rules.closeMinute)} น.`,
    weeklyClosure: closedDays.length > 0 ? `ปิดทุกวัน${closedDays.join(' และ ')}` : 'เปิดทุกวัน',
    upcomingClosures: rules.closedDates
      .filter((closure) => closure.date >= today)
      .map((closure) => `${formatDateMedium(closure.date)} (${closure.label})`),
  };
}

export interface BookingStepCopy {
  title: string;
  text: string;
}

/** สามขั้นของการจอง เรียงตรงกับขั้นในหน้าจอง (เลือกเวลาและห้อง → ข้อมูลผู้จอง → ผลการจอง) */
export const BOOKING_STEPS: BookingStepCopy[] = [
  {
    title: 'เลือกวัน เวลา และจำนวนคน',
    text: 'ระบบแสดงว่าห้องไหนว่าง พร้อมราคารวมและมัดจำของแต่ละห้อง',
  },
  {
    title: 'กรอกชื่อและเบอร์โทร แล้วส่งคำขอ',
    text: 'ตรวจเงื่อนไขก่อนส่ง เมื่อส่งแล้วร้านกันห้องไว้ให้ทันที',
  },
  {
    title: 'รอร้านยืนยัน แล้วมาเช็กอิน',
    text: 'ติดตามสถานะได้ที่หน้าการจองของฉัน เมื่อมาถึงแจ้งรหัสการจองกับพนักงาน',
  },
];

export interface FeatureCopy {
  icon: 'search' | 'shieldCheck' | 'banknote' | 'smartphone';
  title: string;
  text: string;
}

/**
 * จุดเด่นของระบบจอง แต่ละข้อคือสิ่งที่ต้นแบบนี้ทำได้จริง
 * สามข้อแรกมาจาก requirement ที่พี่แนนยืนยัน (R05 เห็นห้องว่างทันที, R04 ไม่จองซ้อน, R06 จองเองบนมือถือ)
 */
export const FEATURES: FeatureCopy[] = [
  {
    icon: 'search',
    title: 'เห็นห้องว่างทันที',
    text: 'เลือกวัน เวลา และจำนวนคน แล้วรู้เลยว่าห้องไหนว่าง ห้องไหนไม่ว่าง',
  },
  {
    icon: 'shieldCheck',
    title: 'ไม่จองซ้อนกัน',
    text: 'ส่งคำขอแล้วระบบกันห้องให้ทันที คนอื่นจองช่วงเวลาเดียวกันไม่ได้',
  },
  {
    icon: 'smartphone',
    title: 'จองเองได้บนมือถือ',
    text: 'ปุ่มใหญ่ กดง่ายด้วยมือเดียว ใช้ได้ทั้งมือถือ แท็บเล็ต และคอมพิวเตอร์',
  },
  {
    icon: 'banknote',
    title: 'รู้ราคาก่อนจอง',
    text: 'ราคารวม มัดจำ และเงื่อนไขการยกเลิก แสดงครบก่อนกดส่งคำขอ',
  },
];
