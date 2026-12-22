import type { Room } from './types';
import type { BusinessRules } from './businessRules';
import { formatBaht } from './pricing';
import { WEEKDAY_NAMES, formatDateShort, formatDuration, formatTimeRange } from './time';

/** ข้อมูลที่พี่แนนยืนยันในการสัมภาษณ์ Hackathon Season 1 และจุดที่ต้นแบบนำไปใช้ */
export interface ConfirmedRequirement {
  id: string;
  statement: string;
  usedIn: string;
}

export const confirmedRequirements: ConfirmedRequirement[] = [
  {
    id: 'R01',
    statement: 'ลูกค้าส่วนใหญ่ติดต่อผ่าน LINE OA ของร้าน โดยแจ้งวัน เวลา และจำนวนคน',
    usedIn:
      'การค้นหาห้องเริ่มจากวัน เวลา และจำนวนคน และพนักงานบันทึกรายการที่ลูกค้าทักมาทาง LINE ได้โดยระบุช่องทาง',
  },
  {
    id: 'R02',
    statement: 'พนักงานหน้าร้าน 2 คน แบ่งกะเช้าและกะบ่าย คนที่เข้าเวรเป็นผู้รับจอง',
    usedIn:
      'พนักงานแต่ละกะเข้าสู่ระบบด้วยบัญชีของตัวเอง ทุกการกระทำบันทึกผู้ทำและเวลาไว้ในประวัติของรายการ กะถัดไปจึงเห็นว่าใครทำอะไรไว้',
  },
  {
    id: 'R03',
    statement: 'พี่แนนเป็นเจ้าของร้าน ดูภาพรวมและตัดสินกรณีที่พนักงานไม่แน่ใจ',
    usedIn:
      'พนักงานส่งรายการให้เจ้าของร้านตัดสินพร้อมเหตุผล เจ้าของร้านเห็นเคสที่รออยู่ และมีเพียงบัญชีของเจ้าของร้านที่บันทึกผลตัดสินได้',
  },
  {
    id: 'R04',
    statement: 'การจดผิดและข้อมูลหลุดตอนเปลี่ยนกะ เคยทำให้ยืนยันห้องเดียวกันเวลาเดียวกันให้ลูกค้าสองกลุ่ม',
    usedIn:
      'คำขอที่ส่งแล้วกันห้องทันที ระบบตรวจเวลาชนซ้ำตอนบันทึก และปฏิเสธการแก้ไขที่ทำจากข้อมูลซึ่งไม่ใช่ฉบับล่าสุด',
  },
  {
    id: 'R05',
    statement: 'ต้องการลดการจดมือ และเห็นได้ทันทีว่าห้องไหนว่างหรือไม่ว่าง',
    usedIn: 'ลูกค้าและพนักงานดูสถานะห้องจากข้อมูลชุดเดียวกัน มีแถบเวลารายห้องและตารางห้องรายวัน',
  },
  {
    id: 'R06',
    statement: 'ถ้าเป็นไปได้ อยากให้ลูกค้าจองผ่าน LINE ได้เอง',
    usedIn:
      'หน้าจองเองใช้บนมือถือได้ จึงเปิดจากลิงก์ใน LINE ได้ ลูกค้าส่งคำขอและติดตามสถานะเอง ส่วนการเชื่อมต่อ LINE จริงอยู่นอกขอบเขตต้นแบบ',
  },
];

/** ค่าที่ต้นแบบต้องใช้แต่ยังไม่มีคำตอบจากพี่แนน */
export interface Assumption {
  id: string;
  topic: string;
  value: string;
}

export function listAssumptions(rules: BusinessRules, rooms: Room[]): Assumption[] {
  const capacities = rooms.map((room) => room.capacity);
  const prices = rooms.map((room) => room.pricePerHour);
  const weeklyClosures = rules.closedWeekdays.map((weekday) => `ทุกวัน${WEEKDAY_NAMES[weekday]}`);
  const specialClosures = rules.closedDates.map((closure) => `${formatDateShort(closure.date)} (${closure.label})`);

  return [
    {
      id: 'A01',
      topic: 'ห้องและราคา',
      value: `${rooms.length} ห้อง (${rooms.map((room) => room.name).join(', ')}) รองรับ ${Math.min(
        ...capacities,
      )}–${Math.max(...capacities)} คน ราคา ${formatBaht(Math.min(...prices))}–${formatBaht(
        Math.max(...prices),
      )} ต่อชั่วโมง`,
    },
    {
      id: 'A02',
      topic: 'เวลาเปิดร้าน',
      value: `${formatTimeRange(rules.openMinute, rules.closeMinute)} น.`,
    },
    {
      id: 'A03',
      topic: 'วันปิด',
      value: [...weeklyClosures, ...specialClosures].join(', ') || 'ไม่มีวันปิด',
    },
    {
      id: 'A04',
      topic: 'รอบเวลา',
      value: `เวลาเริ่มต้องลงรอบทุก ${rules.slotMinutes} นาที`,
    },
    {
      id: 'A05',
      topic: 'ระยะเวลาจอง',
      value: `${formatDuration(rules.minDurationMinutes)} ถึง ${formatDuration(
        rules.maxDurationMinutes,
      )} เพิ่มทีละ ${rules.durationStepMinutes} นาที`,
    },
    {
      id: 'A06',
      topic: 'เวลาเตรียมห้อง',
      value: `เว้น ${rules.bufferMinutes} นาทีระหว่างสองการจองในห้องเดียวกัน`,
    },
    {
      id: 'A07',
      topic: 'การจองล่วงหน้า',
      value: `ไม่เกิน ${rules.maxAdvanceDays} วัน และต้องเป็นเวลาที่ยังไม่ผ่าน`,
    },
    {
      id: 'A08',
      topic: 'มัดจำ',
      value:
        rules.depositRate > 0
          ? `${Math.round(rules.depositRate * 100)}% ของราคารวม พนักงานบันทึกว่ารับแล้วตอนยืนยัน`
          : 'ไม่เก็บมัดจำ',
    },
    {
      id: 'A09',
      topic: 'ขั้นตอนยืนยัน',
      value: 'คำขอจากเว็บอยู่ในสถานะรอยืนยันและกันห้องไว้ จนกว่าพนักงานจะยืนยันหรือปฏิเสธ',
    },
    {
      id: 'A10',
      topic: 'การยกเลิก',
      value: `ลูกค้ายกเลิกเองได้ก่อนเวลาเริ่ม ได้มัดจำคืนเมื่อยกเลิกล่วงหน้าอย่างน้อย ${rules.freeCancelHours} ชม.`,
    },
    {
      id: 'A11',
      topic: 'เช็กอินและไม่มาตามนัด',
      value: `เช็กอินได้ตั้งแต่ ${rules.checkInOpensMinutesBefore} นาทีก่อนเวลาเริ่ม บันทึกไม่มาตามนัดได้เมื่อเลยเวลาเริ่ม ${rules.noShowGraceMinutes} นาที และพนักงานเลือกเองว่าจะปล่อยห้องหรือไม่`,
    },
    {
      id: 'A12',
      topic: 'ข้อมูลลูกค้า',
      value: 'ต้องมีชื่อและเบอร์โทร ส่วนชื่อ LINE ไม่บังคับ',
    },
  ];
}
