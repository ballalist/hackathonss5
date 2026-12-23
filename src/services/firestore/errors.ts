import { ApiError } from '../apiError';

export const NETWORK_MESSAGE = 'เชื่อมต่อระบบจองไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตแล้วลองอีกครั้ง';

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
