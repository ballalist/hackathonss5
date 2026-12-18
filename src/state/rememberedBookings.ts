import { useSyncExternalStore } from 'react';
import { readJson, writeJson } from '../services/storage';
import { browserStorage } from './services';

const STORAGE_KEY = 'spacebar.my-bookings.v1';

function readStoredIds(): string[] {
  const stored = readJson(browserStorage, STORAGE_KEY);
  return Array.isArray(stored) ? stored.filter((item): item is string => typeof item === 'string') : [];
}

/**
 * รหัสการจองที่ทำจากอุปกรณ์นี้ ใช้แสดงหน้า "การจองของฉัน" โดยไม่ต้องมีระบบล็อกอิน
 * เป็นความสะดวกของผู้ใช้คนเดียว ข้อมูลจริงยังอยู่ในที่เก็บรายการจองกลาง
 */
let rememberedIds = readStoredIds();
const listeners = new Set<() => void>();

function setRememberedIds(next: string[]): void {
  rememberedIds = next;
  writeJson(browserStorage, STORAGE_KEY, next);
  listeners.forEach((listener) => listener());
}

export function rememberBooking(bookingId: string): void {
  if (rememberedIds.includes(bookingId)) return;
  setRememberedIds([bookingId, ...rememberedIds]);
}

export function forgetAllBookings(): void {
  setRememberedIds([]);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useRememberedBookingIds(): string[] {
  return useSyncExternalStore(subscribe, () => rememberedIds);
}
