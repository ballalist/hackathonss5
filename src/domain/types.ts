/** วันที่ตามเวลาร้าน รูปแบบ YYYY-MM-DD */
export type IsoDate = string;

/** นาทีนับจากเที่ยงคืนตามเวลาร้าน เช่น 09:30 = 570 */
export type MinuteOfDay = number;

/** จุดเวลาตามเวลาร้าน (Asia/Bangkok) ใช้เทียบกับช่วงเวลาจอง */
export interface ShopDateTime {
  date: IsoDate;
  minute: MinuteOfDay;
}

export interface Room {
  id: string;
  name: string;
  capacity: number;
  pricePerHour: number;
  description: string;
  amenities: string[];
}

export type StaffRole = 'staff' | 'owner';
export type Shift = 'morning' | 'afternoon';

export interface StaffMember {
  id: string;
  name: string;
  role: StaffRole;
  shift: Shift | null;
}

export type BookingStatus = 'pending' | 'confirmed' | 'checked_in' | 'cancelled' | 'no_show';

/** ช่องทางที่รายการจองเข้ามา: ลูกค้าจองเองบนเว็บ, พนักงานบันทึกจาก LINE, หรือหน้าร้าน */
export type BookingChannel = 'web' | 'line' | 'walk_in';

export type Actor = { kind: 'customer' } | { kind: 'staff'; staffId: string };

export type BookingEventType =
  | 'created'
  | 'confirmed'
  | 'checked_in'
  | 'cancelled'
  | 'no_show'
  | 'room_released'
  | 'escalated'
  | 'owner_decided';

/** บันทึกว่าใครทำอะไรกับรายการจองเมื่อไร ใช้ส่งต่องานระหว่างกะ */
export interface BookingEvent {
  at: number;
  actor: Actor;
  type: BookingEventType;
  detail: string;
}

export interface CustomerContact {
  name: string;
  phone: string;
  lineName: string;
}

export interface Booking {
  /** รหัสการจองที่ลูกค้าเห็น เช่น SB-7K2Q */
  id: string;
  roomId: string;
  date: IsoDate;
  startMinute: MinuteOfDay;
  endMinute: MinuteOfDay;
  attendeeCount: number;
  customer: CustomerContact;
  note: string;
  channel: BookingChannel;
  status: BookingStatus;
  /** true = รายการนี้ยังกันห้องอยู่ รายการอื่นจองทับช่วงเวลานี้ไม่ได้ */
  blocksAvailability: boolean;
  totalPrice: number;
  depositAmount: number;
  depositReceived: boolean;
  /** พนักงานไม่แน่ใจและส่งให้เจ้าของร้านตัดสิน */
  needsOwnerDecision: boolean;
  /** เพิ่มทุกครั้งที่แก้ไข ใช้ตรวจว่าข้อมูลที่เปิดอยู่ยังเป็นฉบับล่าสุด */
  revision: number;
  createdAt: number;
  updatedAt: number;
  history: BookingEvent[];
}

/** สิ่งที่ผู้ใช้เลือกในฟอร์ม ยังไม่ผ่านการตรวจ จึงอาจยังว่างได้ */
export interface TimeSelection {
  date: IsoDate;
  startMinute: MinuteOfDay | null;
  durationMinutes: number | null;
}

/** ช่วงเวลาที่ตรวจผ่านแล้ว */
export interface ConfirmedTimeSelection {
  date: IsoDate;
  startMinute: MinuteOfDay;
  durationMinutes: number;
}
