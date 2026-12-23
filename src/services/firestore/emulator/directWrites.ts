import { type Firestore, Timestamp, type WriteBatch, doc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { expect } from 'vitest';
import { rooms } from '../../../data/rooms';
import { demoStaffAccounts } from '../../../data/staffAccounts';
import { createBookingRecord } from '../../../domain/bookingFactory';
import { businessRules } from '../../../domain/businessRules';
import type { Actor, Booking, IsoDate } from '../../../domain/types';
import { MAIN_SPACE, staffKeyFor, toBookingDoc } from '../bookingDoc';
import { firebaseErrorCode } from '../errors';
import { expiryFields, spaceRefs } from '../refs';
import { cellGridFor, cellsFor } from '../roomDay';
import { minuteOf, openDateFromNow } from './harness';

/**
 * เขียนฐานข้อมูลตรง ๆ แบบผู้ที่ไม่ใช้หน้าเว็บของเรา ใช้ทดสอบ firestore.rules
 * แต่ละข้อเริ่มจากคำขอที่ถูกต้อง แล้วเปลี่ยนทีละอย่าง จึงรู้ว่าถูกปฏิเสธเพราะสิ่งที่เปลี่ยน
 */
export const CUSTOMER: Actor = { kind: 'customer' };
export const grid = cellGridFor(businessRules);
export const LONG_AGO = Timestamp.fromMillis(Date.now() - 60_000);
export const TOMORROW = Timestamp.fromMillis(Date.now() + 86_400_000);
export const FAR_FUTURE = Timestamp.fromMillis(Date.now() + 60 * 86_400_000);

export type Data = Record<string, unknown>;

export async function verdict(operation: Promise<unknown>): Promise<'allowed' | 'denied'> {
  try {
    await operation;
    return 'allowed';
  } catch (error) {
    if (firebaseErrorCode(error) === 'permission-denied') return 'denied';
    throw error;
  }
}

export async function expectAllowed(operation: Promise<unknown>): Promise<void> {
  expect(await verdict(operation)).toBe('allowed');
}

export async function expectDenied(operation: Promise<unknown>): Promise<void> {
  expect(await verdict(operation)).toBe('denied');
}

/** ข้อมูลที่เปลี่ยนบางช่อง ค่า undefined คือตัดช่องนั้นออก */
export function withChanges(valid: Data, changes: Data = {}): Data {
  return Object.fromEntries(Object.entries({ ...valid, ...changes }).filter(([, value]) => value !== undefined));
}

export function cellsBetween(start: string, end: string): string[] {
  return cellsFor({ startMinute: minuteOf(start), endMinute: minuteOf(end) }, grid);
}

export interface BookingSpec {
  space?: string;
  uid?: string;
  actor?: Actor;
  /** ชื่อเอกสารของรายการจอง ถ้าไม่ระบุได้ชื่อใหม่ทุกครั้ง */
  bid?: string;
  code?: string;
  roomId?: string;
  date?: IsoDate;
  start?: string;
  durationMinutes?: number;
  createdAt?: number;
  confirmImmediately?: boolean;
  channel?: Booking['channel'];
  /** ช่องที่ตารางห้องว่างมีอยู่ก่อนแล้ว */
  takenBefore?: string[];
  /** ค่าที่ผู้โจมตีเปลี่ยนในเอกสารแต่ละฉบับ */
  booking?: Data | ((valid: Booking) => Data);
  day?: Data;
  codeDoc?: Data;
  lookupDoc?: Data;
  skip?: ('day' | 'code' | 'lookup')[];
}

let nextBid = 0;

/** เอกสารทุกฉบับของการจองหนึ่งรายการแบบที่หน้าเว็บส่ง พร้อมค่าที่ถูกเปลี่ยน */
export function prepareBooking(db: Firestore, spec: BookingSpec = {}) {
  const space = spec.space ?? MAIN_SPACE;
  const refs = spaceRefs(db, space);
  const room = rooms.find((candidate) => candidate.id === (spec.roomId ?? 'tab'));
  if (!room) throw new Error(`ไม่มีห้อง ${spec.roomId}`);
  const actor = spec.actor ?? CUSTOMER;
  const booking = createBookingRecord({
    id: spec.code ?? 'SB-TEST',
    draft: {
      roomId: room.id,
      selection: {
        date: spec.date ?? openDateFromNow(3),
        startMinute: minuteOf(spec.start ?? '10:00'),
        durationMinutes: spec.durationMinutes ?? 60,
      },
      attendeeCount: 2,
      customer: { name: 'คุณทดสอบ', phone: '0800000001', lineName: 'test' },
      note: '',
      channel: spec.channel ?? (actor.kind === 'customer' ? 'web' : 'line'),
    },
    room,
    rules: businessRules,
    actor,
    nowMs: spec.createdAt ?? Date.now(),
    confirmImmediately: spec.confirmImmediately ?? false,
    depositReceived: false,
  });
  nextBid += 1;
  const bid = spec.bid ?? `raw-${nextBid}`;
  const expiry = expiryFields(space, Date.now());

  const ownerUid = actor.kind === 'customer' ? (spec.uid ?? 'customer-a') : '';
  const changes = typeof spec.booking === 'function' ? spec.booking(booking) : spec.booking;
  const data = withChanges(
    { ...toBookingDoc(booking, { space, ownerUid }), sAt: serverTimestamp(), ...expiry },
    changes,
  );
  // ผู้โจมตีที่เปลี่ยนห้องหรือวันของรายการ เขียนตารางของห้องและวันนั้นให้ตรงกันด้วย
  const roomId = data.roomId as string;
  const date = data.date as string;
  const day = withChanges(
    {
      roomId,
      date,
      taken: [...(spec.takenBefore ?? []), ...cellsFor(booking, grid)],
      lastOp: 'claim',
      lastBid: bid,
      sAt: serverTimestamp(),
      ...expiry,
    },
    spec.day,
  );

  const skip = new Set(spec.skip);
  function addTo(batch: WriteBatch): void {
    batch.set(refs.booking(bid), data);
    if (!skip.has('day')) batch.set(refs.roomDay(roomId, date), day);
    if (!skip.has('code')) batch.set(refs.code(data.code as string), withChanges({ bid, ...expiry }, spec.codeDoc));
    if (!skip.has('lookup')) {
      batch.set(refs.lookup(data.lookupId as string), withChanges({ bid, ...expiry }, spec.lookupDoc));
    }
  }
  return { bid, booking, day, addTo };
}

/** ส่งการจองเป็นชุดเขียนเดียว */
export async function submitBooking(db: Firestore, spec: BookingSpec = {}): Promise<{ bid: string; booking: Booking }> {
  const { bid, booking, addTo } = prepareBooking(db, spec);
  const batch = writeBatch(db);
  addTo(batch);
  await batch.commit();
  return { bid, booking };
}

export function openStaffSession(db: Firestore, uid: string, staffId: string, overrides: Data = {}): Promise<void> {
  const account = demoStaffAccounts.find((candidate) => candidate.staffId === staffId);
  if (!account) throw new Error(`ไม่มีบัญชีของ ${staffId}`);
  const session = {
    staffId,
    key: staffKeyFor(account.username, account.password),
    sAt: serverTimestamp(),
    expireAt: Timestamp.fromMillis(Date.now() + 12 * 3_600_000),
  };
  return setDoc(doc(db, 'staffSessions', uid), withChanges(session, overrides));
}

/** ผู้ดูแลทำให้สิทธิ์ของพนักงานหมดอายุ เหมือนเวลาผ่านไปครบ 12 ชั่วโมง */
export function expireStaffSession(admin: Firestore, uid: string, staffId: string): Promise<void> {
  return setDoc(doc(admin, 'staffSessions', uid), { staffId, expireAt: LONG_AGO });
}
