import type { RuleIssue } from '../domain/bookingValidation';
import type { Booking } from '../domain/types';

export type ApiErrorKind =
  | 'network'
  | 'validation'
  | 'conflict'
  | 'stale'
  | 'not_found'
  | 'not_allowed'
  /** ส่งไปแล้วแต่การเชื่อมต่อขาดก่อนได้คำตอบ จึงยังไม่รู้ว่าบันทึกหรือไม่ */
  | 'unconfirmed'
  /** ยังไม่เข้าสู่ระบบ หรือชื่อผู้ใช้กับรหัสผ่านไม่ถูกต้อง */
  | 'unauthenticated';

/** ข้อผิดพลาดจากชั้นข้อมูล แยกชนิดเพื่อให้หน้าจอเลือกข้อความและทางออกที่เหมาะสม */
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly issues: RuleIssue[];
  /** ฉบับที่ส่งไปแล้วแต่ยังไม่รู้ผล (kind เป็น unconfirmed) ถ้าบันทึกไปแล้วจะมาถึงหน้าจอเองเมื่อเชื่อมต่อได้ */
  readonly unconfirmed: Booking | null;

  constructor(kind: ApiErrorKind, message: string, issues: RuleIssue[] = [], unconfirmed: Booking | null = null) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.issues = issues;
    this.unconfirmed = unconfirmed;
  }
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  return new ApiError('network', 'เกิดข้อผิดพลาดที่ไม่คาดคิด ลองอีกครั้ง');
}

export type DemoFlag = 'failNextRequest' | 'raceOnNextCreate';

/** ตัวช่วยสาธิต: ให้คำขอถัดไปล้มเหลว หรือมีลูกค้าอีกรายจองตัดหน้า */
export interface DemoHooks {
  consume(flag: DemoFlag): boolean;
}

/** เวลาหน่วงจำลองเครือข่ายของโหมดที่เก็บข้อมูลในเบราว์เซอร์ และของการจำลองคำขอล้มเหลว (มิลลิวินาที) */
export const DEFAULT_LATENCY_MS = 450;

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
