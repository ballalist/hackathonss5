import { type Firestore, Timestamp, collection, doc } from 'firebase/firestore';
import type { IsoDate } from '../../domain/types';
import { SANDBOX_LIFETIME_MS, isSandboxSpace } from './bookingDoc';
import { roomDayId } from './roomDay';

/** ที่อยู่ของทุกเอกสารในพื้นที่ข้อมูลหนึ่ง (โครงข้อมูลอธิบายไว้ใน bookingDoc.ts) */
export function spaceRefs(db: Firestore, space: string) {
  const inSpace = (name: string) => collection(db, 'spaces', space, name);
  return {
    /** เอกสารที่บอกว่าพื้นที่ทดลองนี้มีข้อมูลตัวอย่างแล้ว */
    marker: doc(db, 'spaces', space),
    bookings: inSpace('bookings'),
    roomDays: inSpace('roomDays'),
    grants: inSpace('grants'),
    newBooking: () => doc(inSpace('bookings')),
    booking: (bid: string) => doc(inSpace('bookings'), bid),
    roomDay: (roomId: string, date: IsoDate) => doc(inSpace('roomDays'), roomDayId(roomId, date)),
    code: (code: string) => doc(inSpace('codes'), code),
    lookup: (lookupId: string) => doc(inSpace('lookups'), lookupId),
    grant: (uid: string, bid: string) => doc(inSpace('grants'), `${uid}_${bid}`),
  };
}

export type SpaceRefs = ReturnType<typeof spaceRefs>;

/**
 * ช่องวันหมดอายุของเอกสารในพื้นที่ทดลอง ฐานข้อมูลลบเอกสารที่เลยเวลานี้เอง (นโยบาย TTL)
 * ข้อมูลจริงของร้านไม่มีช่องนี้ จึงไม่ถูกลบ
 */
export function expiryFields(space: string, nowMs: number): { expireAt?: Timestamp } {
  return isSandboxSpace(space) ? { expireAt: Timestamp.fromMillis(nowMs + SANDBOX_LIFETIME_MS) } : {};
}
