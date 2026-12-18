import type {
  Actor,
  Booking,
  BookingChannel,
  BookingEvent,
  BookingStatus,
  IsoDate,
  Room,
  ShopDateTime,
} from '../domain/types';
import { type BusinessRules, findOpenDate, isOpenOn, shiftAt } from '../domain/businessRules';
import { CREATED_DETAILS } from '../domain/bookingFactory';
import { describeConfirmation } from '../domain/bookingStatus';
import { quotePrice } from '../domain/pricing';
import { addDays, fromShopDateTime, isBefore, parseTime, toShopDateTime } from '../domain/time';
import { staffIdForShift } from './staff';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

type SeedDay = 'previous' | 'today' | 'next' | 'later';
type SeedPlan = 'pending' | 'confirmed' | 'cancelled' | 'no_show';

interface SeedSpec {
  id: string;
  day: SeedDay;
  roomId: string;
  start: string;
  end: string;
  people: number;
  customer: [name: string, phone: string, lineName: string];
  channel: BookingChannel;
  plan: SeedPlan;
  note?: string;
  /** ยืนยันแล้วแต่ยังไม่รับมัดจำ */
  depositPending?: boolean;
  /** ปล่อยให้ค้างสถานะยืนยันแล้วแม้เลยเวลา เพื่อให้มีรายการรอสรุป */
  leaveUnresolved?: boolean;
  ownerQuestion?: string;
  cancelReason?: string;
}

/** ชื่อและเบอร์โทรทั้งหมดเป็นข้อมูลสมมติ */
const SEED_SPECS: SeedSpec[] = [
  {
    id: 'SB-P1A1',
    day: 'previous',
    roomId: 'tab',
    start: '10:00',
    end: '11:30',
    people: 3,
    customer: ['คุณแพร', '0800000111', 'praew.p'],
    channel: 'web',
    plan: 'confirmed',
  },
  {
    id: 'SB-P1B1',
    day: 'previous',
    roomId: 'shift',
    start: '15:00',
    end: '17:00',
    people: 5,
    customer: ['คุณเจ', '0800000112', ''],
    channel: 'line',
    plan: 'confirmed',
    leaveUnresolved: true,
    note: 'ลูกค้าแจ้งว่าอาจมาช้า',
  },
  {
    id: 'SB-P1C1',
    day: 'previous',
    roomId: 'enter',
    start: '11:00',
    end: '12:00',
    people: 8,
    customer: ['คุณวิน', '0800000113', 'win_w'],
    channel: 'line',
    plan: 'no_show',
  },
  {
    id: 'SB-D0A1',
    day: 'today',
    roomId: 'tab',
    start: '09:00',
    end: '10:00',
    people: 3,
    customer: ['คุณกานต์', '0800000101', 'karn.k'],
    channel: 'line',
    plan: 'confirmed',
  },
  {
    id: 'SB-D0A2',
    day: 'today',
    roomId: 'tab',
    start: '13:00',
    end: '15:00',
    people: 4,
    customer: ['คุณพิม', '0800000102', ''],
    channel: 'web',
    plan: 'confirmed',
  },
  {
    id: 'SB-D0A3',
    day: 'today',
    roomId: 'tab',
    start: '17:30',
    end: '19:30',
    people: 2,
    customer: ['คุณจูน', '0800000103', 'june.j'],
    channel: 'web',
    plan: 'pending',
  },
  {
    id: 'SB-D0B1',
    day: 'today',
    roomId: 'shift',
    start: '10:00',
    end: '12:00',
    people: 5,
    customer: ['คุณธนา', '0800000104', 'thana'],
    channel: 'line',
    plan: 'confirmed',
  },
  {
    id: 'SB-D0B2',
    day: 'today',
    roomId: 'shift',
    start: '14:00',
    end: '16:00',
    people: 6,
    customer: ['คุณเมย์', '0800000105', ''],
    channel: 'web',
    plan: 'pending',
    note: 'ขอปลั๊กพ่วงเพิ่ม 1 ชุด',
  },
  {
    id: 'SB-D0C1',
    day: 'today',
    roomId: 'enter',
    start: '09:30',
    end: '12:30',
    people: 8,
    customer: ['คุณบอส', '0800000106', 'boss.b'],
    channel: 'line',
    plan: 'confirmed',
  },
  {
    id: 'SB-D0C2',
    day: 'today',
    roomId: 'enter',
    start: '15:00',
    end: '17:00',
    people: 9,
    customer: ['คุณฝน', '0800000107', 'fon_f'],
    channel: 'line',
    plan: 'confirmed',
    depositPending: true,
  },
  {
    id: 'SB-D0D1',
    day: 'today',
    roomId: 'ctrl',
    start: '13:00',
    end: '17:00',
    people: 14,
    customer: ['คุณอาร์ต', '0800000108', ''],
    channel: 'walk_in',
    plan: 'confirmed',
  },
  {
    id: 'SB-D0D2',
    day: 'today',
    roomId: 'ctrl',
    start: '10:00',
    end: '11:00',
    people: 12,
    customer: ['คุณนิว', '0800000109', 'new.n'],
    channel: 'web',
    plan: 'cancelled',
    cancelReason: 'เลื่อนประชุมไปสัปดาห์หน้า',
  },
  {
    id: 'SB-D1A1',
    day: 'next',
    roomId: 'tab',
    start: '10:00',
    end: '12:00',
    people: 4,
    customer: ['คุณโอ๊ต', '0800000121', ''],
    channel: 'web',
    plan: 'pending',
  },
  {
    id: 'SB-D1B1',
    day: 'next',
    roomId: 'shift',
    start: '13:00',
    end: '14:30',
    people: 5,
    customer: ['คุณมุก', '0800000122', 'mook.m'],
    channel: 'line',
    plan: 'confirmed',
  },
  {
    id: 'SB-D1C1',
    day: 'next',
    roomId: 'enter',
    start: '16:00',
    end: '18:00',
    people: 10,
    customer: ['คุณเบล', '0800000123', 'belle'],
    channel: 'line',
    plan: 'pending',
    ownerQuestion: 'ลูกค้าประจำขอไม่วางมัดจำ รับจองได้ไหม',
  },
  {
    id: 'SB-D1D1',
    day: 'next',
    roomId: 'ctrl',
    start: '09:00',
    end: '12:00',
    people: 16,
    customer: ['คุณต้า', '0800000124', ''],
    channel: 'line',
    plan: 'confirmed',
  },
  {
    id: 'SB-D2B1',
    day: 'later',
    roomId: 'shift',
    start: '09:00',
    end: '11:00',
    people: 6,
    customer: ['คุณไอซ์', '0800000131', 'ice.i'],
    channel: 'web',
    plan: 'pending',
  },
  {
    id: 'SB-D2C1',
    day: 'later',
    roomId: 'enter',
    start: '13:00',
    end: '16:00',
    people: 7,
    customer: ['คุณปอ', '0800000132', ''],
    channel: 'line',
    plan: 'confirmed',
  },
];

function staffActorAt(epochMs: number, rules: BusinessRules): Actor {
  return { kind: 'staff', staffId: staffIdForShift(shiftAt(toShopDateTime(epochMs).minute, rules)) };
}

function minuteOf(time: string): number {
  const minute = parseTime(time);
  if (minute === null) throw new Error(`เวลาในข้อมูลตัวอย่างไม่ถูกต้อง: ${time}`);
  return minute;
}

/**
 * การจองที่ยืนยันแล้วซึ่งอยู่ในช่วงเวลาจองตอนนี้และเริ่มหลังสุด: ปล่อยไว้ยังไม่เช็กอิน
 * เพื่อให้มีรายการที่พนักงานเช็กอินได้ทันทีเมื่อเปิดต้นแบบในเวลาเปิดร้าน
 */
function findAwaitingArrivalId(now: ShopDateTime, dates: Record<SeedDay, IsoDate>): string | null {
  let latest: SeedSpec | null = null;
  for (const spec of SEED_SPECS) {
    if (spec.plan !== 'confirmed') continue;
    const date = dates[spec.day];
    const isInProgress = !isBefore(now, date, minuteOf(spec.start)) && isBefore(now, date, minuteOf(spec.end));
    if (isInProgress && (!latest || minuteOf(spec.start) > minuteOf(latest.start))) latest = spec;
  }
  return latest ? latest.id : null;
}

const DEMO_MINUTE = 12 * 60 + 50;

/**
 * เวลาในช่วงเปิดร้านที่ใกล้ที่สุดซึ่งยังมาไม่ถึง ใช้เป็นค่าแนะนำเมื่อผู้ทดสอบเปิดต้นแบบนอกเวลาเปิดร้าน
 * เลือก 12:50 เพราะข้อมูลตัวอย่างทุกวันมีการจองที่ยืนยันแล้วเริ่ม 13:00 จึงอยู่ในช่วงเช็กอินพอดี
 */
export function suggestDemoMoment(now: ShopDateTime, rules: BusinessRules): ShopDateTime {
  const from = isOpenOn(now.date, rules) && now.minute < DEMO_MINUTE ? now.date : addDays(now.date, 1);
  return { date: findOpenDate(from, rules), minute: DEMO_MINUTE };
}

/**
 * สร้างข้อมูลตัวอย่างโดยอิงวันและเวลาปัจจุบัน
 * รายการของวันนี้ที่ถึงเวลาแล้วจะถูกปรับเป็นเช็กอินแล้ว เพื่อให้กระดานดูสมจริงไม่ว่าเปิดตอนกี่โมง
 */
export function createSeedBookings(nowMs: number, rules: BusinessRules, rooms: Room[]): Booking[] {
  const now = toShopDateTime(nowMs);
  const today = findOpenDate(now.date, rules);
  const next = findOpenDate(addDays(today, 1), rules);
  const dates: Record<SeedDay, IsoDate> = {
    previous: findOpenDate(addDays(now.date, -1), rules, -1),
    today,
    next,
    later: findOpenDate(addDays(next, 1), rules),
  };
  const awaitingArrivalId = findAwaitingArrivalId(now, dates);

  return SEED_SPECS.map((spec, index) => {
    const room = rooms.find((candidate) => candidate.id === spec.roomId);
    if (!room) throw new Error(`ไม่พบห้อง ${spec.roomId} ในข้อมูลตัวอย่าง`);

    const date = dates[spec.day];
    const startMinute = minuteOf(spec.start);
    const endMinute = minuteOf(spec.end);
    const startMs = fromShopDateTime({ date, minute: startMinute });
    const hasStarted = !isBefore(now, date, startMinute);

    let status: BookingStatus = spec.plan;
    if ((spec.plan === 'pending' || spec.plan === 'confirmed') && hasStarted) {
      const staysOpen = spec.leaveUnresolved === true || spec.id === awaitingArrivalId;
      status = staysOpen ? 'confirmed' : 'checked_in';
    }

    const createdAt = Math.min(startMs - 20 * HOUR_MS, nowMs - (index + 2) * 40 * MINUTE_MS);
    const confirmedAt = createdAt + 25 * MINUTE_MS;
    const creator: Actor = spec.channel === 'web' ? { kind: 'customer' } : staffActorAt(createdAt, rules);
    const quote = quotePrice(room.pricePerHour, endMinute - startMinute, rules);

    const history: BookingEvent[] = [
      { at: createdAt, actor: creator, type: 'created', detail: CREATED_DETAILS[spec.channel] },
    ];
    const depositReceived = status !== 'pending' && status !== 'cancelled' && !spec.depositPending;

    if (status === 'confirmed' || status === 'checked_in' || status === 'no_show') {
      history.push({
        at: confirmedAt,
        actor: staffActorAt(confirmedAt, rules),
        type: 'confirmed',
        detail: describeConfirmation(depositReceived, quote.deposit, ''),
      });
    }
    if (status === 'checked_in') {
      const checkedInAt = Math.max(confirmedAt + MINUTE_MS, startMs - 4 * MINUTE_MS);
      history.push({
        at: checkedInAt,
        actor: staffActorAt(checkedInAt, rules),
        type: 'checked_in',
        detail: 'ลูกค้าเช็กอิน',
      });
    }
    if (status === 'no_show') {
      const recordedAt = startMs + 20 * MINUTE_MS;
      history.push({
        at: recordedAt,
        actor: staffActorAt(recordedAt, rules),
        type: 'no_show',
        detail: 'บันทึกไม่มาตามนัด และปล่อยห้อง — ติดต่อทาง LINE แล้วไม่ตอบ',
      });
    }
    if (status === 'cancelled') {
      history.push({
        at: Math.min(createdAt + 3 * HOUR_MS, nowMs - MINUTE_MS),
        actor: { kind: 'customer' },
        type: 'cancelled',
        detail: `ลูกค้ายกเลิกเอง — ${spec.cancelReason ?? 'ไม่ระบุเหตุผล'}`,
      });
    }
    const needsOwnerDecision = Boolean(spec.ownerQuestion) && (status === 'pending' || status === 'confirmed');
    if (needsOwnerDecision) {
      const askedAt = createdAt + 10 * MINUTE_MS;
      history.push({
        at: askedAt,
        actor: staffActorAt(askedAt, rules),
        type: 'escalated',
        detail: `ส่งให้เจ้าของร้านตัดสิน — ${spec.ownerQuestion}`,
      });
    }
    history.sort((a, b) => a.at - b.at);

    const [name, phone, lineName] = spec.customer;

    return {
      id: spec.id,
      roomId: room.id,
      date,
      startMinute,
      endMinute,
      attendeeCount: spec.people,
      customer: { name, phone, lineName },
      note: spec.note ?? '',
      channel: spec.channel,
      status,
      blocksAvailability: status !== 'cancelled' && status !== 'no_show',
      totalPrice: quote.total,
      depositAmount: quote.deposit,
      depositReceived,
      needsOwnerDecision,
      revision: history.length,
      createdAt,
      updatedAt: history[history.length - 1].at,
      history,
    };
  });
}
