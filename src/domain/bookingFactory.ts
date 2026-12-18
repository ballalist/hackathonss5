import type {
  Actor,
  Booking,
  BookingChannel,
  BookingEvent,
  ConfirmedTimeSelection,
  CustomerContact,
  Room,
} from './types';
import type { BusinessRules } from './businessRules';
import { describeConfirmation } from './bookingStatus';
import { normalizePhone } from './bookingValidation';
import { quotePrice } from './pricing';

export const CHANNEL_LABELS: Record<BookingChannel, string> = {
  web: 'จองเองบนเว็บ',
  line: 'LINE',
  walk_in: 'หน้าร้าน',
};

/** ข้อความในประวัติของเหตุการณ์แรก ตามช่องทางที่รายการเข้ามา */
export const CREATED_DETAILS: Record<BookingChannel, string> = {
  web: 'ลูกค้าส่งคำขอจองผ่านเว็บ',
  line: 'พนักงานบันทึกการจองที่ลูกค้าแจ้งทาง LINE',
  walk_in: 'พนักงานบันทึกการจองที่หน้าร้าน',
};

export interface NewBookingDraft {
  roomId: string;
  selection: ConfirmedTimeSelection;
  attendeeCount: number;
  customer: CustomerContact;
  note: string;
  channel: BookingChannel;
}

/** สร้างรายการจองใหม่จากข้อมูลที่ตรวจผ่านแล้ว พร้อมราคา มัดจำ และประวัติเหตุการณ์แรก */
export function createBookingRecord(params: {
  id: string;
  draft: NewBookingDraft;
  room: Room;
  rules: BusinessRules;
  actor: Actor;
  nowMs: number;
  /** true เมื่อพนักงานบันทึกและยืนยันในขั้นตอนเดียว */
  confirmImmediately: boolean;
  depositReceived: boolean;
}): Booking {
  const { id, draft, room, rules, actor, nowMs, confirmImmediately, depositReceived } = params;
  const quote = quotePrice(room.pricePerHour, draft.selection.durationMinutes, rules);

  const history: BookingEvent[] = [
    { at: nowMs, actor, type: 'created', detail: CREATED_DETAILS[draft.channel] },
  ];
  if (confirmImmediately) {
    history.push({
      at: nowMs,
      actor,
      type: 'confirmed',
      detail: describeConfirmation(depositReceived, quote.deposit, ''),
    });
  }

  return {
    id,
    roomId: room.id,
    date: draft.selection.date,
    startMinute: draft.selection.startMinute,
    endMinute: draft.selection.startMinute + draft.selection.durationMinutes,
    attendeeCount: draft.attendeeCount,
    customer: {
      name: draft.customer.name.trim(),
      phone: normalizePhone(draft.customer.phone),
      lineName: draft.customer.lineName.trim(),
    },
    note: draft.note.trim(),
    channel: draft.channel,
    status: confirmImmediately ? 'confirmed' : 'pending',
    blocksAvailability: true,
    totalPrice: quote.total,
    depositAmount: quote.deposit,
    depositReceived: confirmImmediately && depositReceived,
    needsOwnerDecision: false,
    revision: 1,
    createdAt: nowMs,
    updatedAt: nowMs,
    history,
  };
}

/** ตัดตัวอักษรที่อ่านสับสนออก (0/O, 1/I) เพราะลูกค้าต้องพิมพ์รหัสเอง */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateBookingCode(existingIds: ReadonlySet<string>, random: () => number = Math.random): string {
  for (;;) {
    let suffix = '';
    for (let i = 0; i < 4; i += 1) {
      suffix += CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)];
    }
    const code = `SB-${suffix}`;
    if (!existingIds.has(code)) return code;
  }
}
