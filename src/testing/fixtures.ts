import type { Booking, ShopDateTime } from '../domain/types';
import { fromShopDateTime } from '../domain/time';

/** วันศุกร์ที่ 18 ธันวาคม 2569 เวลา 10:00 น. (วันจันทร์ถัดไปคือ 2026-12-21) */
export const FRIDAY_10AM: ShopDateTime = { date: '2026-12-18', minute: 10 * 60 };

export function at(date: string, time: string): ShopDateTime {
  const [hours, minutes] = time.split(':').map(Number);
  return { date, minute: hours * 60 + minutes };
}

export function atMs(date: string, time: string): number {
  return fromShopDateTime(at(date, time));
}

export function minutes(time: string): number {
  return at('2026-01-01', time).minute;
}

/** รายการจองตั้งต้นสำหรับการทดสอบ: ห้อง Shift วันเสาร์ 10:00–12:00 สถานะรอยืนยัน */
export function makeBooking(overrides: Partial<Booking> = {}): Booking {
  const createdAt = atMs('2026-12-18', '09:00');
  return {
    id: 'SB-TEST',
    roomId: 'shift',
    date: '2026-12-19',
    startMinute: minutes('10:00'),
    endMinute: minutes('12:00'),
    attendeeCount: 4,
    customer: { name: 'คุณทดสอบ', phone: '0812345678', lineName: '' },
    note: '',
    channel: 'web',
    status: 'pending',
    blocksAvailability: true,
    totalPrice: 600,
    depositAmount: 300,
    depositReceived: false,
    needsOwnerDecision: false,
    revision: 1,
    createdAt,
    updatedAt: createdAt,
    history: [{ at: createdAt, actor: { kind: 'customer' }, type: 'created', detail: 'ลูกค้าส่งคำขอจองผ่านเว็บ' }],
    ...overrides,
  };
}
