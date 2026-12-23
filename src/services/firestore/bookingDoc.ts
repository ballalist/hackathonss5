import type { Actor, Booking, BookingEvent } from '../../domain/types';
import { sha256Hex } from './sha256';

/**
 * รูปแบบข้อมูลใน Cloud Firestore และรหัสที่คำนวณจากข้อมูล (ไฟล์นี้ไม่เรียกฐานข้อมูล จึงทดสอบได้โดยไม่ต้องต่อเครือข่าย)
 *
 * ทุกอย่างอยู่ใต้ spaces/{space}:
 *   bookings/{bid}   รายการจองฉบับเต็ม (มีชื่อและเบอร์โทร) อ่านได้เฉพาะเจ้าของรายการ ผู้ที่พิสูจน์รหัสกับเบอร์โทร และพนักงาน
 *   roomDays/{id}    ตารางห้องว่างของห้องหนึ่งในวันหนึ่ง ไม่มีข้อมูลส่วนตัว (ดู roomDay.ts)
 *   codes/{code}     กันรหัสการจองซ้ำ
 *   lookups/{id}     ทางเข้าของการค้นหาด้วยรหัสการจองกับเบอร์โทร
 *   grants/{id}      สิทธิ์อ่านรายการของอุปกรณ์ที่ค้นหาสำเร็จ
 * ค่าคงที่และสูตรในไฟล์นี้ต้องตรงกับ firestore.rules (มีการทดสอบเทียบให้)
 */

/** พื้นที่ข้อมูลจริงของร้าน */
export const MAIN_SPACE = 'main';

const SANDBOX_PREFIX = 'demo-';
const SANDBOX_SUFFIX_LENGTH = 20;
const SANDBOX_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** พื้นที่ทดสอบ: ข้อมูลตัวอย่างของเบราว์เซอร์หนึ่งเครื่อง แยกจากข้อมูลจริงของร้าน และหมดอายุเอง */
export function isSandboxSpace(space: string): boolean {
  return new RegExp(`^${SANDBOX_PREFIX}[a-z0-9]{${SANDBOX_SUFFIX_LENGTH}}$`).test(space);
}

/** ชื่อพื้นที่ทดสอบใหม่ เดาไม่ได้ จึงมีเพียงเบราว์เซอร์ที่สร้างเท่านั้นที่เปิดข้อมูลชุดนี้ */
export function createSandboxSpace(): string {
  const values = new Uint32Array(SANDBOX_SUFFIX_LENGTH);
  const source = (globalThis as { crypto?: Crypto }).crypto;
  if (source?.getRandomValues) {
    source.getRandomValues(values);
  } else {
    for (let i = 0; i < values.length; i += 1) values[i] = Math.floor(Math.random() * 0x1_0000_0000);
  }
  return SANDBOX_PREFIX + Array.from(values, (value) => SANDBOX_ALPHABET[value % SANDBOX_ALPHABET.length]).join('');
}

/** อายุของข้อมูลในพื้นที่ทดสอบ ฐานข้อมูลลบเอกสารที่เลยเวลานี้ให้เอง (นโยบาย TTL ของช่อง expireAt) */
export const SANDBOX_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * ชื่อเอกสารที่ใช้ค้นหาการจองด้วยรหัสกับเบอร์โทร ต้องรู้ทั้งสองอย่างจึงคำนวณชื่อนี้ได้
 * ฐานข้อมูลไม่ให้ไล่ดูรายชื่อเอกสารชุดนี้ การรู้ชื่อจึงเท่ากับการพิสูจน์ว่ารู้รหัสและเบอร์โทร
 */
export function lookupIdFor(space: string, code: string, phone: string): string {
  return sha256Hex(`${space}|${code}|${phone}`);
}

/**
 * ตัวพิสูจน์รหัสผ่านของบัญชีพนักงาน: หน้าเว็บส่งค่านี้ กติกาของฐานข้อมูลเทียบ SHA-256 ของค่านี้กับค่าที่เก็บในกติกา
 * รหัสผ่านจึงไม่ถูกส่งหรือเก็บตรง ๆ (แต่บัญชีสาธิตเปิดเผยใน README อยู่แล้ว ดูข้อจำกัดใน docs/database.md)
 */
export function staffKeyFor(username: string, password: string): string {
  return sha256Hex(`spacebar-staff|${username}|${password}`);
}

/** ค่าที่เก็บใน firestore.rules ของแต่ละบัญชี */
export function staffKeyHashFor(username: string, password: string): string {
  return sha256Hex(staffKeyFor(username, password));
}

/** ช่องของรายการจองที่เปลี่ยนได้หลังสร้าง ช่องอื่นฐานข้อมูลไม่ยอมให้แก้ */
const MUTABLE_FIELDS = [
  'status',
  'blocksAvailability',
  'depositReceived',
  'needsOwnerDecision',
  'revision',
  'updatedAt',
  'history',
] as const;

type MutableField = (typeof MUTABLE_FIELDS)[number];

function plainActor(actor: Actor): Actor {
  return actor.kind === 'staff' ? { kind: 'staff', staffId: actor.staffId } : { kind: 'customer' };
}

function plainEvent(event: BookingEvent): BookingEvent {
  return { at: event.at, actor: plainActor(event.actor), type: event.type, detail: event.detail };
}

export interface BookingDocIdentity {
  space: string;
  /** uid ของลูกค้าที่จองเอง หรือค่าว่างเมื่อพนักงานบันทึกให้หรือเป็นข้อมูลตัวอย่าง */
  ownerUid: string;
}

/** รายการจอง → ข้อมูลของเอกสาร (ยังไม่รวมเวลาของ server และช่องของพื้นที่ทดสอบ ซึ่งผู้เขียนเติมตอนบันทึก) */
export function toBookingDoc(booking: Booking, identity: BookingDocIdentity) {
  return {
    code: booking.id,
    roomId: booking.roomId,
    date: booking.date,
    startMinute: booking.startMinute,
    endMinute: booking.endMinute,
    attendeeCount: booking.attendeeCount,
    customer: {
      name: booking.customer.name,
      phone: booking.customer.phone,
      lineName: booking.customer.lineName,
    },
    note: booking.note,
    channel: booking.channel,
    status: booking.status,
    blocksAvailability: booking.blocksAvailability,
    totalPrice: booking.totalPrice,
    depositAmount: booking.depositAmount,
    depositReceived: booking.depositReceived,
    needsOwnerDecision: booking.needsOwnerDecision,
    revision: booking.revision,
    createdAt: booking.createdAt,
    updatedAt: booking.updatedAt,
    history: booking.history.map(plainEvent),
    ownerUid: identity.ownerUid,
    lookupId: lookupIdFor(identity.space, booking.id, booking.customer.phone),
  };
}

/** ช่องที่ต้องส่งเมื่อเปลี่ยนสถานะ */
export function toBookingUpdate(updated: Booking): Record<MutableField, unknown> {
  return {
    status: updated.status,
    blocksAvailability: updated.blocksAvailability,
    depositReceived: updated.depositReceived,
    needsOwnerDecision: updated.needsOwnerDecision,
    revision: updated.revision,
    updatedAt: updated.updatedAt,
    history: updated.history.map(plainEvent),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function parseActor(value: unknown): Actor {
  if (isRecord(value) && value.kind === 'staff' && typeof value.staffId === 'string') {
    return { kind: 'staff', staffId: value.staffId };
  }
  return { kind: 'customer' };
}

function parseEvent(value: unknown): BookingEvent | null {
  if (!isRecord(value) || typeof value.at !== 'number' || typeof value.type !== 'string') return null;
  return {
    at: value.at,
    actor: parseActor(value.actor),
    type: value.type as BookingEvent['type'],
    detail: text(value.detail),
  };
}

/** ข้อมูลของเอกสาร → รายการจอง คืน null เมื่อเอกสารไม่ครบพอจะแสดง (ไม่ให้เอกสารเสียหนึ่งฉบับทำทั้งหน้าพัง) */
export function fromBookingDoc(data: unknown): Booking | null {
  if (!isRecord(data)) return null;
  const { code, roomId, date, startMinute, endMinute, revision, history } = data;
  if (
    typeof code !== 'string' ||
    typeof roomId !== 'string' ||
    typeof date !== 'string' ||
    typeof startMinute !== 'number' ||
    typeof endMinute !== 'number' ||
    typeof revision !== 'number' ||
    !Array.isArray(history)
  ) {
    return null;
  }
  const customer = isRecord(data.customer) ? data.customer : {};
  return {
    id: code,
    roomId,
    date,
    startMinute,
    endMinute,
    attendeeCount: typeof data.attendeeCount === 'number' ? data.attendeeCount : 0,
    customer: { name: text(customer.name), phone: text(customer.phone), lineName: text(customer.lineName) },
    note: text(data.note),
    channel: data.channel === 'line' || data.channel === 'walk_in' ? data.channel : 'web',
    status: text(data.status) as Booking['status'],
    blocksAvailability: data.blocksAvailability === true,
    totalPrice: typeof data.totalPrice === 'number' ? data.totalPrice : 0,
    depositAmount: typeof data.depositAmount === 'number' ? data.depositAmount : 0,
    depositReceived: data.depositReceived === true,
    needsOwnerDecision: data.needsOwnerDecision === true,
    revision,
    createdAt: typeof data.createdAt === 'number' ? data.createdAt : 0,
    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : 0,
    history: history.map(parseEvent).filter((event): event is BookingEvent => event !== null),
  };
}
