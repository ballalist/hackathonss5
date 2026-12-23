import { ApiError } from '../apiError';

export const NETWORK_MESSAGE = 'เชื่อมต่อระบบจองไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง';

/** การเชื่อมต่อขาดหลังส่งไปแล้ว: บอกตามจริงว่ายังไม่รู้ผล ผู้ใช้จะได้ไม่ไปจองห้องอื่นซ้ำ */
export const UNCONFIRMED_MESSAGE =
  'การเชื่อมต่อขาดก่อนได้คำตอบ รายการนี้อาจบันทึกไปแล้ว เมื่อเชื่อมต่อได้ให้กดอีกครั้ง ระบบจะไม่บันทึกซ้ำ';

/** รหัสข้อผิดพลาดของ Firebase เช่น permission-denied หรือข้อความว่างเมื่อไม่ใช่ error ของ Firebase */
export function firebaseErrorCode(error: unknown): string {
  if (typeof error !== 'object' || error === null) return '';
  const { name, code } = error as { name?: unknown; code?: unknown };
  return name === 'FirebaseError' && typeof code === 'string' ? code : '';
}

/** firestore.rules ปฏิเสธคำขอ */
export function isPermissionDenied(error: unknown): boolean {
  return firebaseErrorCode(error) === 'permission-denied';
}

/** ข้อผิดพลาดอื่นจากฐานข้อมูลถือเป็นปัญหาการเชื่อมต่อ ผู้ใช้ลองใหม่ได้ */
export function toNetworkError(error: unknown): ApiError {
  return error instanceof ApiError ? error : new ApiError('network', NETWORK_MESSAGE);
}
