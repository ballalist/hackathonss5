import type { BusinessRules } from '../../domain/businessRules';
import { formatTime, parseTime } from '../../domain/time';
import type { Booking, IsoDate, MinuteOfDay } from '../../domain/types';

/**
 * ตารางห้องว่างที่เก็บใน Firestore: หนึ่งเอกสารต่อห้องต่อวัน แบ่งวันเป็นช่องเวลาเท่า ๆ กัน
 *
 * การจองหนึ่งรายการกันช่องตั้งแต่เวลาเริ่มจนถึงเวลาสิ้นสุดบวกเวลาเตรียมห้อง สองรายการจึงขัดกัน
 * (เวลาทับกัน หรือเว้นเวลาเตรียมห้องไม่พอ) ก็ต่อเมื่อใช้ช่องเดียวกัน ฐานข้อมูลยอมให้ "เพิ่ม" ช่องที่ยังว่างเท่านั้น
 * คำขอสองรายการที่มาพร้อมกันจึงสำเร็จได้รายการเดียว แม้ทั้งสองหน้าจอยังเห็นว่าห้องว่าง
 *
 * เอกสารนี้ไม่มีชื่อ เบอร์โทร หรือรหัสการจอง ลูกค้าทุกคนจึงอ่านได้เพื่อดูห้องว่าง
 */
export interface RoomDay {
  roomId: string;
  date: IsoDate;
  /** ช่องที่ไม่ว่าง ระบุด้วยเวลาเริ่มของช่อง เช่น ['10:00', '10:15'] เรียงตามลำดับที่ถูกจอง */
  taken: string[];
}

export interface CellGrid {
  /** ขนาดช่องเป็นนาที: ทุกเวลาเริ่ม ระยะเวลา และเวลาเตรียมห้องต้องหารลงตัว */
  cellMinutes: number;
  bufferMinutes: number;
}

function greatestCommonDivisor(a: number, b: number): number {
  return b === 0 ? a : greatestCommonDivisor(b, a % b);
}

/** ขนาดช่องที่ใหญ่ที่สุดซึ่งยังแทนทุกช่วงเวลาตามกติกาได้พอดี (กติกาปัจจุบันได้ 15 นาที) */
export function cellGridFor(rules: BusinessRules): CellGrid {
  const steps = [
    rules.openMinute,
    rules.slotMinutes,
    rules.minDurationMinutes,
    rules.durationStepMinutes,
    rules.bufferMinutes,
  ].filter((step) => step > 0);
  return { cellMinutes: steps.reduce(greatestCommonDivisor), bufferMinutes: rules.bufferMinutes };
}

export function roomDayId(roomId: string, date: IsoDate): string {
  return `${roomId}_${date}`;
}

interface TimeRange {
  startMinute: MinuteOfDay;
  endMinute: MinuteOfDay;
}

/** ช่องที่การจองช่วงนี้กัน: [เวลาเริ่ม, เวลาสิ้นสุด + เวลาเตรียมห้อง) สูตรเดียวกับ cellsOf ใน firestore.rules */
export function cellsFor(range: TimeRange, grid: CellGrid): string[] {
  const count = (range.endMinute + grid.bufferMinutes - range.startMinute) / grid.cellMinutes;
  if (range.startMinute % grid.cellMinutes !== 0 || !Number.isInteger(count) || count <= 0) {
    throw new Error(`ช่วงเวลา ${range.startMinute}-${range.endMinute} ไม่ลงช่องขนาด ${grid.cellMinutes} นาที`);
  }
  return Array.from({ length: count }, (_, index) => formatTime(range.startMinute + index * grid.cellMinutes));
}

/** มีช่องที่ขอซึ่งถูกกันไว้แล้วหรือไม่ */
export function isAnyTaken(day: RoomDay, cells: string[]): boolean {
  return cells.some((cell) => day.taken.includes(cell));
}

/** อ่านเอกสารจากฐานข้อมูล คืน null เมื่อไม่มีเอกสารหรือข้อมูลไม่ครบ */
export function parseRoomDay(data: Record<string, unknown> | undefined): RoomDay | null {
  if (!data || typeof data.roomId !== 'string' || typeof data.date !== 'string' || !Array.isArray(data.taken)) return null;
  return {
    roomId: data.roomId,
    date: data.date,
    taken: data.taken.filter((cell): cell is string => typeof cell === 'string'),
  };
}

function busyPlaceholder(day: RoomDay, startMinute: MinuteOfDay, endMinute: MinuteOfDay): Booking {
  return {
    id: `busy:${roomDayId(day.roomId, day.date)}:${formatTime(startMinute)}`,
    roomId: day.roomId,
    date: day.date,
    startMinute,
    endMinute,
    attendeeCount: 0,
    customer: { name: '', phone: '', lineName: '' },
    note: '',
    channel: 'web',
    status: 'confirmed',
    blocksAvailability: true,
    totalPrice: 0,
    depositAmount: 0,
    depositReceived: false,
    needsOwnerDecision: false,
    revision: 0,
    createdAt: 0,
    updatedAt: 0,
    history: [],
  };
}

/**
 * แปลงตารางห้องว่างเป็นรายการ "ไม่ว่าง" สำหรับหน้าจอที่ไม่มีสิทธิ์อ่านรายการจองของคนอื่น
 * กติกาการจองฝั่งหน้าจอ (findConflict) จึงใช้ได้เหมือนเดิมโดยไม่ต้องรู้ว่าใครจอง
 *
 * ช่องของรายการที่หน้าจอนี้อ่านได้อยู่แล้ว (known) ไม่ถูกสร้างซ้ำ
 * ช่องที่ติดกันรวมเป็นช่วงเดียว: กติกาปัจจุบันมีช่องว่างคั่นระหว่างสองการจองเสมอ จึงได้หนึ่งช่วงต่อหนึ่งการจอง
 */
export function buildBusyPlaceholders(days: Iterable<RoomDay>, known: Iterable<Booking>, grid: CellGrid): Booking[] {
  const coveredByDay = new Map<string, Set<string>>();
  for (const booking of known) {
    if (!booking.blocksAvailability) continue;
    const id = roomDayId(booking.roomId, booking.date);
    const covered = coveredByDay.get(id) ?? new Set<string>();
    cellsFor(booking, grid).forEach((cell) => covered.add(cell));
    coveredByDay.set(id, covered);
  }

  const placeholders: Booking[] = [];
  for (const day of days) {
    const covered = coveredByDay.get(roomDayId(day.roomId, day.date));
    const minutes = day.taken
      .filter((cell) => !covered?.has(cell))
      .map(parseTime)
      .filter((minute): minute is MinuteOfDay => minute !== null)
      .sort((a, b) => a - b);

    let runStart = 0;
    for (let i = 1; i <= minutes.length; i += 1) {
      if (i < minutes.length && minutes[i] - minutes[i - 1] <= grid.cellMinutes) continue;
      const startMinute = minutes[runStart];
      // ท้ายช่วงคือเวลาเตรียมห้อง จึงหักออกเพื่อให้ได้เวลาสิ้นสุดของการจอง
      const endMinute = minutes[i - 1] + grid.cellMinutes - grid.bufferMinutes;
      placeholders.push(busyPlaceholder(day, startMinute, Math.max(startMinute, endMinute)));
      runStart = i;
    }
  }
  return placeholders;
}
