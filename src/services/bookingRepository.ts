import type { Booking } from '../domain/types';
import { type KeyValueStorage, readJson, writeJson } from './storage';

export const BOOKINGS_STORAGE_KEY = 'spacebar.bookings.v1';

function isBookingList(value: unknown): value is Booking[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as Booking).id === 'string' &&
        typeof (item as Booking).roomId === 'string' &&
        typeof (item as Booking).revision === 'number' &&
        Array.isArray((item as Booking).history),
    )
  );
}

/**
 * ที่เก็บรายการจองชุดเดียวของต้นแบบ (แทนฐานข้อมูลกลาง)
 * อ่านจาก storage ทุกครั้ง เพื่อให้เห็นรายการที่แท็บอื่นเพิ่งบันทึก
 */
export class BookingRepository {
  private memory: Booking[] | null = null;

  constructor(
    private readonly storage: KeyValueStorage | null,
    private readonly createSeed: () => Booking[],
  ) {}

  load(): Booking[] {
    const stored = readJson(this.storage, BOOKINGS_STORAGE_KEY);
    if (isBookingList(stored)) return stored;
    if (this.memory) return this.memory;
    return this.reset();
  }

  save(bookings: Booking[]): void {
    this.memory = bookings;
    writeJson(this.storage, BOOKINGS_STORAGE_KEY, bookings);
  }

  /** ล้างข้อมูลแล้วสร้างข้อมูลตัวอย่างใหม่ */
  reset(): Booking[] {
    const seeded = this.createSeed();
    this.save(seeded);
    return seeded;
  }
}
