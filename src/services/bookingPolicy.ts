import type { BookingAction } from '../domain/bookingStatus';
import type { BookingRequestInput } from '../domain/bookingValidation';
import type { Actor, StaffMember } from '../domain/types';
import { ApiError } from './apiError';

/** สิ่งที่ชั้นข้อมูลรู้เกี่ยวกับฝั่งร้าน: รายชื่อผู้ทำรายการ และใครเข้าสู่ระบบอยู่ */
export interface StaffContext {
  staff: StaffMember[];
  /** staffId ของผู้ที่เข้าสู่ระบบอยู่ (null = ยังไม่เข้าสู่ระบบ) */
  signedInStaffId: () => string | null;
}

/**
 * ผู้ทำรายการฝั่งร้านต้องเป็นคนเดียวกับที่เข้าสู่ระบบอยู่ ไม่เชื่อชื่อที่หน้าจอส่งมา
 * พนักงานจึงอ้างเป็นเจ้าของร้านเพื่อบันทึกผลตัดสินไม่ได้ และประวัติของรายการบอกผู้ทำได้ตรง (R02, R03)
 */
export function requireStaff(actor: Actor, context: StaffContext): StaffMember {
  if (actor.kind !== 'staff') {
    throw new ApiError('not_allowed', 'รายการนี้ต้องทำโดยพนักงาน');
  }
  const signedInStaffId = context.signedInStaffId();
  if (signedInStaffId === null) {
    throw new ApiError('unauthenticated', 'เข้าสู่ระบบพนักงานก่อนทำรายการนี้');
  }
  const member = context.staff.find((candidate) => candidate.id === actor.staffId);
  if (!member) {
    throw new ApiError('not_allowed', 'ไม่พบผู้ทำรายการนี้ในระบบ ออกจากระบบแล้วเข้าใหม่อีกครั้ง');
  }
  if (member.id !== signedInStaffId) {
    throw new ApiError('not_allowed', 'ผู้ทำรายการไม่ตรงกับบัญชีที่เข้าสู่ระบบอยู่ ออกจากระบบแล้วเข้าใหม่อีกครั้ง');
  }
  return member;
}

/** ลูกค้าส่งได้เฉพาะคำขอจากเว็บที่รอยืนยัน ส่วนช่องทาง LINE และหน้าร้านต้องบันทึกโดยพนักงานที่ระบบรู้จัก */
export function authorizeCreate(
  input: BookingRequestInput,
  actor: Actor,
  confirmImmediately: boolean,
  context: StaffContext,
): void {
  if (actor.kind === 'customer') {
    if (confirmImmediately) throw new ApiError('not_allowed', 'เฉพาะพนักงานที่ยืนยันการจองได้');
    if (input.channel !== 'web') throw new ApiError('not_allowed', 'การจองจาก LINE หรือหน้าร้านต้องบันทึกโดยพนักงาน');
    return;
  }
  requireStaff(actor, context);
  if (input.channel === 'web') {
    throw new ApiError('not_allowed', 'พนักงานบันทึกได้เฉพาะการจองที่ลูกค้าแจ้งทาง LINE หรือหน้าร้าน');
  }
}

/** ลูกค้ายกเลิกรายการของตัวเองได้ รายการอื่นทั้งหมดเป็นของพนักงาน และผลตัดสินเป็นของเจ้าของร้านเท่านั้น */
export function authorizeAction(action: BookingAction, actor: Actor, context: StaffContext): void {
  if (action.type === 'cancel' && actor.kind === 'customer') return;
  const member = requireStaff(actor, context);
  if (action.type === 'owner_decide' && member.role !== 'owner') {
    throw new ApiError('not_allowed', 'เฉพาะเจ้าของร้านที่บันทึกผลตัดสินได้');
  }
}
