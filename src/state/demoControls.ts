import { useSyncExternalStore } from 'react';
import type { ShopDateTime } from '../domain/types';
import { formatTime, fromShopDateTime, isValidIsoDate, parseTime } from '../domain/time';
import type { DemoFlag, DemoHooks } from '../services/apiError';

export interface DemoState {
  /** เวลาจำลองสำหรับทดสอบเช็กอินและไม่มาตามนัด null = ใช้เวลาจริง */
  simulatedNow: ShopDateTime | null;
  failNextRequest: boolean;
  raceOnNextCreate: boolean;
}

/** ชื่อของเวลาจำลองในที่อยู่หน้าเว็บ */
export const DEMO_NOW_PARAM = 'demoNow';

/** ค่าที่ parseDemoNow อ่านกลับได้ */
export function formatDemoNow({ date, minute }: ShopDateTime): string {
  return `${date}T${formatTime(minute)}`;
}

/**
 * เวลาจำลองตั้งต้นจากที่อยู่หน้าเว็บ เช่น ?demoNow=2026-12-18T13:10
 * ใช้เปิดต้นแบบในสถานการณ์ที่กำหนดได้แน่นอน ชุดทดสอบ UI (scripts/ui-smoke.mjs) พึ่งค่านี้
 */
export function parseDemoNow(search: string): ShopDateTime | null {
  const match = new URLSearchParams(search).get(DEMO_NOW_PARAM)?.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/);
  if (!match || !isValidIsoDate(match[1])) return null;
  const minute = parseTime(match[2]);
  return minute === null ? null : { date: match[1], minute };
}

function readInitialSimulatedNow(): ShopDateTime | null {
  return typeof window === 'undefined' ? null : parseDemoNow(window.location.search);
}

/**
 * ตัวควบคุมสำหรับสาธิตต้นแบบ: เวลาจำลอง และการจำลองเหตุขัดข้องในคำขอถัดไป
 * เป็น store ภายนอก React เพราะชั้นข้อมูลต้องอ่านค่าได้โดยไม่ผ่าน component
 */
export class DemoControls implements DemoHooks {
  private state: DemoState = {
    simulatedNow: readInitialSimulatedNow(),
    failNextRequest: false,
    raceOnNextCreate: false,
  };
  private readonly listeners = new Set<() => void>();
  /** เวลาของ server ลบเวลาของเครื่องนี้ ใช้แก้เวลาจริงเมื่อนาฬิกาของเครื่องคลาด (ดู loadFirebaseConfig) */
  private clockOffsetMs = 0;

  getState = (): DemoState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  update(patch: Partial<DemoState>): void {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  /** ใช้ค่าที่ตั้งไว้หนึ่งครั้งแล้วปิดเอง */
  consume(flag: DemoFlag): boolean {
    if (!this.state[flag]) return false;
    this.update(flag === 'failNextRequest' ? { failNextRequest: false } : { raceOnNextCreate: false });
    return true;
  }

  setClockOffset(offsetMs: number): void {
    if (offsetMs === this.clockOffsetMs) return;
    this.clockOffsetMs = offsetMs;
    this.listeners.forEach((listener) => listener());
  }

  /** เวลาจริงตอนนี้ แก้ตามนาฬิกาของ server แล้ว */
  realNowMs = (): number => Date.now() + this.clockOffsetMs;

  nowMs = (): number => (this.state.simulatedNow ? fromShopDateTime(this.state.simulatedNow) : this.realNowMs());
}

export const demoControls = new DemoControls();

export function useDemoState(): DemoState {
  return useSyncExternalStore(demoControls.subscribe, demoControls.getState);
}
