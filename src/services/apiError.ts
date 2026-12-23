import type { RuleIssue } from '../domain/bookingValidation';

export type ApiErrorKind =
  | 'network'
  | 'validation'
  | 'conflict'
  | 'stale'
  | 'not_found'
  | 'not_allowed'
  /** ยังไม่เข้าสู่ระบบ หรือชื่อผู้ใช้กับรหัสผ่านไม่ถูกต้อง */
  | 'unauthenticated';

/** ข้อผิดพลาดจากชั้นข้อมูล แยกชนิดเพื่อให้หน้าจอเลือกข้อความและทางออกที่เหมาะสม */
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly issues: RuleIssue[];

  constructor(kind: ApiErrorKind, message: string, issues: RuleIssue[] = []) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.issues = issues;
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
